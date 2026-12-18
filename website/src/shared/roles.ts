// Who does what. The server checks these rights on every request, and the menu, the
// buttons and the Team page are all drawn from them, so a role can't say one thing and do another.

/** run: theatres, movies, representatives, bookings and approving shows. money: payments and the bank. team: office sign-ins. */
export type Right = "run" | "money" | "team";
export type OfficeRole = "admin" | "manager" | "accountant" | "viewer";
export type AnyRole = OfficeRole | "rep";

export type RoleInfo = {
  name: string;
  /** Who usually has it. */
  who: string;
  /** The job in one sentence. */
  job: string;
  /** The same, said to them. */
  you: string;
  rights: Right[];
};

export const ROLES: Record<AnyRole, RoleInfo> = {
  admin: {
    name: "Admin",
    who: "The owner",
    job: "Can do everything, and decides who else can sign in.",
    you: "You can do everything, and you decide who else can sign in.",
    rights: ["run", "money", "team"],
  },
  manager: {
    name: "Manager",
    who: "Whoever runs the theatres day to day",
    job: "Sets up theatres, movies and bookings, looks after the representatives, and approves their shows.",
    you: "You set up theatres, movies and bookings, look after the representatives, and approve their shows.",
    rights: ["run"],
  },
  accountant: {
    name: "Accountant",
    who: "Whoever handles the money",
    job: "Pays distributors, checks collections against the DCR, and keeps the bank up to date.",
    you: "You pay distributors, check collections against the DCR, and keep the bank up to date.",
    rights: ["money"],
  },
  viewer: {
    name: "View only",
    who: "A partner or anyone who only needs the figures",
    job: "Sees the dashboard, shows and movies. Can't change anything.",
    you: "You can see the dashboard, shows and movies, but not change anything.",
    rights: [],
  },
  rep: {
    name: "Representative",
    who: "The person at the theatre",
    job: "Sends each show's tickets, snacks and parking from the phone app, only for their own theatres.",
    you: "You send each show's tickets, snacks and parking from the phone app, for your own theatres.",
    rights: [],
  },
};

export const OFFICE_ROLES: OfficeRole[] = ["admin", "manager", "accountant", "viewer"];

/** What each role can do, row by row, for the table on the Team page. */
export const ABILITIES: { what: string; right: Right | "look" | "app" }[] = [
  { what: "Enter shows in the phone app", right: "app" },
  { what: "See collections, shows and movies", right: "look" },
  { what: "Approve shows or send them back", right: "run" },
  { what: "Set up theatres, movies and prices", right: "run" },
  { what: "Add representatives and give them theatres", right: "run" },
  { what: "Add distributors and bookings", right: "run" },
  { what: "Pay distributors and enter DCR figures", right: "money" },
  { what: "Keep the bank and cash accounts", right: "money" },
  { what: "Add office people and see sign-ins", right: "team" },
];

/** Whether the role has at least one of these rights. */
export const can = (role: AnyRole, ...anyOf: Right[]) => anyOf.some((r) => ROLES[role].rights.includes(r));

export const abilityOf = (role: AnyRole, right: Right | "look" | "app") =>
  right === "app" ? role === "rep" : right === "look" ? role !== "rep" : can(role, right);

/** A saved role. Anything unknown, such as someone added before there were roles, can only look. */
export const officeRole = (v: unknown): OfficeRole => OFFICE_ROLES.find((r) => r === v) ?? "viewer";
