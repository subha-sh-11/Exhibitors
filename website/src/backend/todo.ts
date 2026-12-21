import { todayInIndia } from "@/backend/core/days";
import { query } from "@/backend/core/db";
import { round2 } from "@/shared/money";
import { can, type OfficeRole } from "@/shared/roles";
import { listDistributors } from "./distributors";
import { officeContact } from "./people";

// What's waiting for each role. The dashboard lists it, so nobody has to go looking.

export type Task = { key: string; text: string; href: string; action: string };
export type Step = Task & { done: boolean };
export type Todo = {
  tasks: Task[];
  /** The first things to set up, while any is still to do. */
  steps: Step[];
  /** Shows waiting for approval, for roles that approve. */
  waiting: number;
};

const s = (n: number, one: string, many: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
const money = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const listed = (names: string[]) => (names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", "));

async function runTasks(tasks: Task[]): Promise<number> {
  const today = todayInIndia();
  const [[shows], bare, unseen, movies, contact, people] = await Promise.all([
    query<{ waiting: string; oldest: string | null; back: string; back_oldest: string | null }>(
      `SELECT COUNT(*) FILTER (WHERE status IN ('SUBMITTED', 'DID_NOT_RUN')) AS waiting,
              MIN(date) FILTER (WHERE status IN ('SUBMITTED', 'DID_NOT_RUN'))::text AS oldest,
              COUNT(*) FILTER (WHERE status = 'SENT_BACK') AS back,
              MIN(date) FILTER (WHERE status = 'SENT_BACK')::text AS back_oldest
         FROM exhibitor_shows`
    ),
    // A theatre's managers enter its shows on the app.
    query<{ name: string }>(
      `SELECT t.theatre AS name FROM theatres t
        WHERE NOT EXISTS (SELECT 1 FROM manager_theatres m JOIN reps r ON r.id = m.rep_id AND r.status = 'approved' WHERE m.theatre_id = t.id::text)
        ORDER BY 1`
    ),
    query<{ name: string; kind: string }>("SELECT name, kind FROM reps WHERE status = 'approved' AND last_sign_in IS NULL ORDER BY name"),
    // Being set up, with the release near or past: its shows can't be entered until it's running.
    query<{ id: string; name: string }>(
      "SELECT id, name FROM movies WHERE status = 'setting_up' AND (release_on IS NULL OR release_on <= $1::date + 7) ORDER BY release_on NULLS LAST, name",
      [today]
    ),
    officeContact(),
    query<{ kind: string }>("SELECT DISTINCT kind FROM reps WHERE status = 'approved'"),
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
  const managers = people.some((p) => p.kind === "manager");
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
      href: unseen.some((r) => r.kind === "manager") ? "/admin/managers" : "/admin/team",
      action: "Send how to sign in",
    });
  }
  if (people.length && !contact) {
    tasks.push({ key: "contact", text: "The app has no office number for managers to call", href: "/admin/team#contact", action: "Add a number" });
  }
  return waiting;
}

async function moneyTasks(tasks: Task[]) {
  const [distributors, [{ n }], loose] = await Promise.all([
    listDistributors(),
    // Film hire counts a booked show as soon as it's sent, so one still to be approved can move it.
    query<{ n: string }>(
      `SELECT COUNT(*) AS n FROM exhibitor_shows s
        WHERE s.status IN ('SUBMITTED', 'SENT_BACK') AND EXISTS (SELECT 1 FROM exhibitor_bookings b WHERE b.movie_id = s.movie_id AND b.theatre_id = s.theatre_id
          AND s.date >= b.starts_on AND (b.ends_on IS NULL OR s.date <= b.ends_on))`
    ),
    // Only once there's an account to link to.
    query<{ name: string }>(
      `SELECT t.theatre AS name FROM theatres t
        WHERE EXISTS (SELECT 1 FROM exhibitor_bank_accounts WHERE active)
          AND (SELECT account_id FROM exhibitor_theatre_accounts w WHERE w.theatre_id = t.id::text AND w.from_on <= $1 ORDER BY from_on DESC LIMIT 1) IS NULL
        ORDER BY 1`,
      [todayInIndia()]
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
  if (loose.length) {
    tasks.push({ key: "link", text: `${listed(loose.map((t) => t.name))} ${loose.length === 1 ? "isn't" : "aren't"} linked to a bank account, so collections there don't reach the bank`, href: "/admin/bank", action: "Link" });
  }
}

async function setupSteps(role: OfficeRole): Promise<Step[]> {
  const [has] = await query<Record<"theatre" | "movie" | "manager" | "booking" | "account", boolean>>(
    `SELECT EXISTS (SELECT 1 FROM theatres) AS theatre, EXISTS (SELECT 1 FROM movies) AS movie,
            EXISTS (SELECT 1 FROM manager_theatres m JOIN reps r ON r.id = m.rep_id) AS manager,
            EXISTS (SELECT 1 FROM exhibitor_bookings) AS booking, EXISTS (SELECT 1 FROM exhibitor_bank_accounts) AS account`
  );
  const steps: Step[] = [];
  if (can(role, "run")) {
    steps.push(
      { key: "theatre", done: has.theatre, text: "Add your theatres", href: "/admin/theatres", action: "Add a theatre" },
      { key: "movie", done: has.movie, text: "Add the movie that's playing", href: "/admin/movies", action: "Add a movie" },
      { key: "manager", done: has.manager, text: "Add a manager and give them their theatres", href: "/admin/managers", action: "Add a manager" },
      { key: "booking", done: has.booking, text: "Book the movie from its distributor", href: "/admin/bookings", action: "Add a booking" }
    );
  }
  if (can(role, "money")) {
    steps.push({ key: "account", done: has.account, text: "Add a bank account with its opening balance", href: "/admin/bank", action: "Add an account" });
  }
  return steps.every((x) => x.done) ? [] : steps;
}

export async function officeTodo(role: OfficeRole): Promise<Todo> {
  const tasks: Task[] = [];
  const steps = await setupSteps(role);
  const waiting = can(role, "run") ? await runTasks(tasks) : 0;
  if (can(role, "money")) await moneyTasks(tasks);
  // A step still to do already says it.
  const open = new Set(steps.filter((x) => !x.done).map((x) => x.key));
  return { tasks: tasks.filter((t) => !(t.key === "no-manager" && open.has("manager"))), steps, waiting };
}
