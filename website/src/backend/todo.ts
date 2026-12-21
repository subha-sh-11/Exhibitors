import { todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { round2 } from "@/shared/money";
import { officeContact } from "./admins";
import { listDistributors } from "./distributors";

// What's waiting for the admin. The dashboard lists it, so nobody has to go looking.

export type Task = { key: string; text: string; href: string; action: string };
export type Step = Task & { done: boolean };
export type Todo = {
  tasks: Task[];
  /** The first things to set up, while any is still to do. */
  steps: Step[];
  /** Shows waiting for approval. */
  waiting: number;
};

const s = (n: number, one: string, many: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
const money = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const listed = (names: string[]) => (names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", "));

async function runTasks(tasks: Task[]): Promise<number> {
  const today = todayInIndia();
  const [[shows], bare, unseen, movies, contact, [{ managers }]] = await Promise.all([
    query<{ waiting: string; oldest: string | null; back: string; back_oldest: string | null }>(
      `SELECT COUNT(*) FILTER (WHERE status IN ('SUBMITTED', 'DID_NOT_RUN')) AS waiting,
              MIN(date) FILTER (WHERE status IN ('SUBMITTED', 'DID_NOT_RUN'))::text AS oldest,
              COUNT(*) FILTER (WHERE status = 'SENT_BACK' AND NOT gone) AS back,
              MIN(date) FILTER (WHERE status = 'SENT_BACK' AND NOT gone)::text AS back_oldest
         -- Nobody can correct a show at a deleted theatre.
         FROM (SELECT status, date, theatre_id IN (SELECT id::text FROM theatres WHERE removed_at IS NOT NULL) AS gone FROM exhibitor_shows) s`
    ),
    // A theatre's managers enter its shows on the app.
    query<{ name: string }>(
      `SELECT t.theatre AS name FROM theatres t
        WHERE t.removed_at IS NULL AND NOT EXISTS (SELECT 1 FROM manager_theatres m JOIN managers r ON r.id = m.manager_id AND r.status = 'approved' WHERE m.theatre_id = t.id::text)
        ORDER BY 1`
    ),
    query<{ name: string }>("SELECT name FROM managers WHERE status = 'approved' AND last_sign_in IS NULL ORDER BY name"),
    // Being set up, with the release near or past: its shows can't be entered until it's running.
    query<{ id: string; name: string }>(
      "SELECT id, name FROM movies WHERE status = 'setting_up' AND (release_on IS NULL OR release_on <= $1::date + 7) ORDER BY release_on NULLS LAST, name",
      [today]
    ),
    officeContact(),
    query<{ managers: boolean }>("SELECT EXISTS (SELECT 1 FROM managers WHERE status = 'approved') AS managers"),
  ]);
  const waiting = Number(shows.waiting);
  const back = Number(shows.back);
  if (waiting) {
    tasks.push({
      key: "approve",
      text: `${s(waiting, "show is", "shows are")} waiting for approval`,
      href: `/admin/canteen-parking?status=waiting&from=${shows.oldest}`,
      action: "Check and approve",
    });
  }
  if (back) {
    tasks.push({
      key: "sent-back",
      text: `${s(back, "show sent back is", "shows sent back are")} still with the theatre`,
      href: `/admin/canteen-parking?status=sent_back&from=${shows.back_oldest}`,
      action: "See them",
    });
  }
  for (const m of movies) {
    tasks.push({ key: `movie-${m.id}`, text: `${m.name} is still being set up, so its shows can't be entered`, href: `/admin/movies/${m.id}`, action: "Finish setting up" });
  }
  if (bare.length) {
    tasks.push({
      key: "no-manager",
      text: `No manager for ${listed(bare.map((t) => t.name))}, so nobody enters ${bare.length === 1 ? "its" : "their"} shows`,
      href: managers ? "/admin/theatres?only=nomanager" : "/admin/managers",
      action: managers ? "Choose a manager" : "Add a manager",
    });
  }
  if (unseen.length) {
    tasks.push({
      key: "not-in",
      text: `${listed(unseen.map((r) => r.name))} ${unseen.length === 1 ? "hasn't" : "haven't"} signed in to the app yet`,
      href: "/admin/managers",
      action: "Send how to sign in",
    });
  }
  if (managers && !contact) {
    tasks.push({ key: "contact", text: "The app has no number for managers to call for help", href: "/admin/managers#contact", action: "Add a number" });
  }
  return waiting;
}

async function moneyTasks(tasks: Task[]) {
  const [distributors, [{ n }]] = await Promise.all([
    listDistributors(),
    // Film hire counts a booked show as soon as it's sent, so one still to be approved can move it.
    query<{ n: string }>(
      `SELECT COUNT(*) AS n FROM exhibitor_shows s
        WHERE s.status IN ('SUBMITTED', 'SENT_BACK') AND EXISTS (SELECT 1 FROM exhibitor_bookings b WHERE b.movie_id = s.movie_id AND b.theatre_id = s.theatre_id
          AND s.date >= b.starts_on AND (b.ends_on IS NULL OR s.date <= b.ends_on))`
    ),
  ]);
  const owed = distributors.filter((d) => d.account.balance > 0);
  if (owed.length) {
    const total = round2(owed.reduce((n, d) => n + d.account.balance, 0));
    tasks.push({
      key: "pay",
      text:
        `${money(total)} to pay ${owed.length === 1 ? owed[0].name : `${owed.length} distributors`}` +
        (Number(n) ? `. ${s(Number(n), "show isn't", "shows aren't")} approved yet, so this can change` : ""),
      href: owed.length === 1 ? `/admin/distributors/${owed[0].id}` : "/admin/distributors",
      action: "See what's owed",
    });
  }
}

async function setupSteps(): Promise<Step[]> {
  const [has] = await query<Record<"theatre" | "movie" | "manager" | "booking", boolean>>(
    `SELECT EXISTS (SELECT 1 FROM theatres WHERE removed_at IS NULL) AS theatre, EXISTS (SELECT 1 FROM movies) AS movie,
            EXISTS (SELECT 1 FROM manager_theatres m JOIN managers r ON r.id = m.manager_id) AS manager,
            EXISTS (SELECT 1 FROM exhibitor_bookings) AS booking`
  );
  const steps: Step[] = [
    { key: "theatre", done: has.theatre, text: "Add your theatres", href: "/admin/theatres", action: "Add a theatre" },
    { key: "movie", done: has.movie, text: "Add the movie that's playing", href: "/admin/movies", action: "Add a movie" },
    { key: "manager", done: has.manager, text: "Add a manager and give them their theatres", href: "/admin/managers", action: "Add a manager" },
    { key: "booking", done: has.booking, text: "Book the movie from its distributor", href: "/admin/bookings", action: "Add a booking" },
  ];
  return steps.every((x) => x.done) ? [] : steps;
}

export async function officeTodo(): Promise<Todo> {
  const tasks: Task[] = [];
  const steps = await setupSteps();
  const waiting = await runTasks(tasks);
  await moneyTasks(tasks);
  // A step still to do already says it.
  const open = new Set(steps.filter((x) => !x.done).map((x) => x.key));
  return { tasks: tasks.filter((t) => !(t.key === "no-manager" && open.has("manager"))), steps, waiting };
}
