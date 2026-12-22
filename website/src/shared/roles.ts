// Who does what. There are two roles: the admin runs everything, and a manager enters the shows of
// the theatres given to them. The Admins page is drawn from this, and the server keeps to it.

export type Role = "admin" | "manager";

export type RoleInfo = {
  name: string;
  /** Who usually has it. */
  who: string;
  /** Where they sign in. */
  where: string;
  /** The job in one sentence. */
  job: string;
};

export const ROLES: Record<Role, RoleInfo> = {
  admin: {
    name: "Admin",
    who: "The owner, and anyone the owner trusts with everything",
    where: "This website and the phone app",
    job: "Does everything: theatres, movies, prices, managers, distributors, approving shows, and reports.",
  },
  manager: {
    name: "Manager",
    who: "The person at the theatre",
    where: "The phone app only",
    job: "Sends each show from their own theatres: how many tickets sold, what canteen and parking collected, and the money that went out. Keeps each canteen's stock.",
  },
};

/** What each role can do, row by row, for the table on the Admins page. */
export const ABILITIES: { what: string; who: Role[] }[] = [
  { what: "Sign in to the phone app", who: ["admin", "manager"] },
  { what: "Enter shows for their own theatres", who: ["admin", "manager"] },
  { what: "Enter shows for every theatre", who: ["admin"] },
  { what: "Approve shows or send them back", who: ["admin"] },
  { what: "Sign in to this website", who: ["admin"] },
  { what: "Set up theatres, movies and ticket prices", who: ["admin"] },
  { what: "Add managers and give them theatres", who: ["admin"] },
  { what: "Add, edit and delete distributors", who: ["admin"] },
  { what: "Keep the cash book of their own theatres", who: ["admin", "manager"] },
  { what: "Keep the canteen book of their own theatres", who: ["admin", "manager"] },
  { what: "See every theatre's cash book, the daily report and reports", who: ["admin"] },
  { what: "See every theatre's canteen book", who: ["admin"] },
  { what: "Add another admin and see sign-ins", who: ["admin"] },
];
