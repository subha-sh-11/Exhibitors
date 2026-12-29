import Constants from "expo-constants";
import { Platform } from "react-native";
import { ApiError, getAuthToken, unauthorized } from "./client";
import { clearLoadCache } from "./loadCache";

export { ApiError, setAuthToken, setUnauthorizedHandler } from "./client";

// Where the server lives. It's the Cine Exhibitors website (Next.js, port 3200):
//  1. EXPO_PUBLIC_API_URL if set (e.g. a deployed URL), else
//  2. the same computer Expo is serving from. On a phone that is the PC's
//     Wi-Fi address, which Expo already knows (hostUri).
function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:3200`;
  }
  const host = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost";
  return `http://${host}:3200`;
}

export const API_URL = resolveBaseUrl();

// A phone on a weak signal can hold a request open forever, and the app has no timeout of its
// own, so each request gives up after this long.
const REQUEST_TIMEOUT_MS = 20_000;

const noConnection = (timedOut: boolean) =>
  new ApiError(
    timedOut
      ? "The server is taking too long to answer. Check your internet and try again."
      : "Cannot reach the server. Check your internet and try again.",
    0,
  );

/** fetch, with a time limit. The limit covers reading the answer too. */
async function fetchWithin(url: string, init: RequestInit, ms: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const data = await res.json().catch((e) => {
      if (controller.signal.aborted) throw e;
      return null;
    });
    return { res, data };
  } catch {
    console.warn(`[api] ${init.method ?? "GET"} ${url} → ${controller.signal.aborted ? "timed out" : "network error"}`);
    throw noConnection(controller.signal.aborted);
  } finally {
    clearTimeout(timer);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = init.method ?? "GET";
  const started = Date.now();
  const token = getAuthToken();
  const { res, data } = await fetchWithin(
    `${API_URL}/api/app${path}`,
    {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    },
    REQUEST_TIMEOUT_MS,
  );
  console.log(`[api] ${method} ${path} → ${res.status} (${Date.now() - started} ms)`);
  if (res.status === 401 && !path.startsWith("/auth/")) unauthorized();
  if (!res.ok) {
    const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
    throw new ApiError(typeof message === "string" ? message : `Request failed (${res.status}).`, res.status);
  }
  // Something changed, so screens load fresh rather than show what they had.
  if (method !== "GET") clearLoadCache();
  return data as T;
}

const send = (method: "POST" | "PUT" | "DELETE", body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

// ---- Types returned by the API ----

export type TheatreRef = { id: string; name: string; station: string; area: string };
export type Me = {
  /** A manager sends their own theatres' shows. An admin reaches every theatre, and approves shows. */
  user: { id: string; name: string; phone: string; role: "admin" | "manager" };
  company: string;
  /** Today's date in India, from the server. */
  today: string;
  /** Who to call for help. Null until an admin sets it. */
  help: { name: string; phone: string } | null;
  theatres: TheatreRef[];
};

/** OPEN: to enter. SUBMITTED: entered, waiting for the admin. SENT_BACK: the admin wants a fix. */
export type ShowStatus = "OPEN" | "SUBMITTED" | "APPROVED" | "SENT_BACK" | "DID_NOT_RUN";

/** Tickets sold in one seat class. The admin sets the price, which includes GST. */
export type TicketLine = { item: string; price: number | null; qty: number | null };
/** The ways a show is paid other than in cash, as in the website's src/shared/lines.ts. They add up to what was paid online. */
export const ONLINE = [
  { key: "edc", title: "EDC (swiping machine)" },
  { key: "viben", title: "Viben" },
  { key: "zomato", title: "Zomato (District)" },
  { key: "other", title: "Other purposes (online)" },
] as const;
export type OnlineKey = (typeof ONLINE)[number]["key"];
export type OnlineBy = Record<OnlineKey, number>;
/** What parks, in the order they're asked for, as in the website's src/shared/lines.ts. */
export const VEHICLES = [
  { key: "car", title: "Cars" },
  { key: "auto", title: "Autos" },
  { key: "bike", title: "Bikes" },
  { key: "cycle", title: "Cycles" },
] as const;
export type VehicleKey = (typeof VEHICLES)[number]["key"];
export type VehicleLine = { key: VehicleKey; rate: number; qty: number };
export type ParkingRates = Record<VehicleKey, number>;
/** What one show sold. vehicles is empty when parking was entered as one total. canteen, parking and other are what each collected in all, in rupees, and online how much of everything was paid online. A 3D show's tickets all carry 18% GST. */
export type ShowSales = { tickets: TicketLine[]; canteen: number; parking: number; vehicles: VehicleLine[]; other: number; online: number; onlineBy: OnlineBy; is3d: boolean };
/** The three single amounts, in the order they're asked for. */
export const AMOUNTS = [
  { key: "canteen", title: "Canteen" },
  { key: "parking", title: "Parking" },
  { key: "other", title: "Other income" },
] as const;
export type AmountKey = (typeof AMOUNTS)[number]["key"];
/** income is everything the show collected. ticketNett is the tickets less their GST and maintenance charge. */
export type Totals = { ticketTotal: number; ticketGst: number; ticketNett: number; canteenTotal: number; parkingTotal: number; otherTotal: number; income: number };

/**
 * A theatre's tickets in the week the movies there are in, up to the day shown. Gross is what the
 * tickets sold for, nett that less GST and the maintenance charge. numbers are the weeks running, such as [2], or [1, 5] for two movies.
 */
export type WeekFigures = { gross: number; nett: number; from: string; numbers: number[] };

/** A show time on a screen. The movie is null until one is picked. */
export type Slot = ShowSales &
  Totals & {
    /** Null until it's entered. */
    id: string | null;
    screenId: string;
    screenName: string;
    slotKey: string;
    label: string;
    time: string | null; // HH:MM, 24-hour
    /** The theatre's usual start time for this show. Null for an extra show. */
    usualTime: string | null;
    /** Why it started at another time than the usual one, such as for a long movie. */
    timeReason: string | null;
    isExtra: boolean;
    /** Not entered, and its start time is still to come. */
    startsLater: boolean;
    status: ShowStatus;
    /** Set when the show didn't run. */
    reason: string | null;
    /** The admin's note when they sent the show back. */
    note: string | null;
    /** Who wrote the note, when their name is known. */
    noteBy: string | null;
    enteredBy: string | null;
    movieId: string | null;
    movieName: string | null;
  };

export type DayScreen = { id: string; name: string; seats: number; shows: Slot[] };

/** A movie to choose for a show. shows has only those already entered for it. */
export type DayMovie = {
  id: string;
  name: string;
  language: string;
  /** Premiere, Day 1, Day 2… Null when it has no release date. */
  dayName: string | null;
  /** False once it's finished, so it can't be chosen for a new show. */
  canEnter: boolean;
  shows: Slot[];
  /** Shows whose start time was moved on this movie's latest earlier day here, to start from again. */
  movedTimes: { screenId: string; slotKey: string; time: string; reason: string; date: string }[];
};

export type Upcoming = { id: string; name: string; language: string; opensOn: string | null; settingUp: boolean };

/** A theatre's cash on a day. collected less online is the cash that came in, and closing what should be left. */
export type Cash = { opening: number; collected: number; online: number; cashIn: number; moneyOut: number; closing: number };

/** What money goes out of a theatre for, as in the website's src/shared/cash.ts. */
export const MONEY_OUT = [
  { key: "wages", title: "Staff wages" },
  { key: "electricity", title: "Electricity" },
  { key: "canteen", title: "Canteen stock" },
  { key: "repairs", title: "Repairs and diesel" },
  { key: "office", title: "Handed to the office" },
  { key: "other", title: "Other" },
] as const;
export type MoneyOut = {
  id: string;
  date: string;
  amount: number;
  kind: string;
  title: string;
  note: string;
  enteredBy: string;
  /** Not for a manager when an admin entered it, or it's too old. */
  canChange: boolean;
};
export type CashBook = {
  theatre: { id: string; name: string };
  date: string;
  today: string;
  cash: Cash;
  onlineBy: OnlineBy;
  ticketTotal: number;
  canteenTotal: number;
  parkingTotal: number;
  otherTotal: number;
  canAdd: boolean;
  entries: MoneyOut[];
};
export type MoneyOutInput = { date: string; amount: number; kind: string; note: string };

/** What a canteen item is counted in, as in the website's src/shared/canteen.ts. */
export const UNITS = ["pcs", "packets", "bottles", "cups", "plates", "kg", "litres", "boxes"] as const;
/** The three kinds of canteen item, as in the website's src/shared/canteen.ts. */
export const KINDS = [
  { key: "stock", title: "Sold from stock", hint: "Cups, water, chips. What isn't sold is there tomorrow." },
  { key: "fresh", title: "Fresh food", hint: "Puffs, samosa. What isn't sold today is dumped." },
  { key: "raw", title: "Raw material", hint: "Maize, Coke box. It goes down by itself as things made from it are sold." },
] as const;
export type Kind = (typeof KINDS)[number]["key"];
/** An item on the canteen's list. price is what one sells for. madeFrom is the raw item it's made from, and makes how many one of that makes. */
export type CanteenItemRef = { id: string; name: string; unit: string; price: number; kind: Kind; madeFrom: string | null; makes: number };
/** One item on one day of the canteen book. */
export type CanteenItem = CanteenItemRef & {
  removed: boolean;
  /** What the day before closed at. */
  carried: number;
  opening: number;
  bought: number;
  boughtAmount: number;
  /** What its purchases add up to. When there are any, received can't be typed. */
  purchased: number;
  sold: number;
  /** Raw material that went into what was sold. */
  used: number;
  wasted: number;
  /** What should be left. */
  expected: number;
  /** What was counted, when it wasn't what should be left. */
  counted: number | null;
  closing: number;
  difference: number;
  sales: number;
  saved: boolean;
};
export type CanteenPurchase = {
  id: string;
  date: string;
  itemId: string;
  item: string;
  unit: string;
  qty: number;
  amount: number;
  note: string;
  enteredBy: string;
  /** Not for a manager when an admin entered it, or it's too old. */
  canChange: boolean;
};
export type CanteenDay = {
  theatre: { id: string; name: string };
  date: string;
  today: string;
  canChange: boolean;
  saved: { by: string; at: string } | null;
  items: CanteenItem[];
  purchases: CanteenPurchase[];
  /** audience is the tickets sold that day. */
  totals: { bought: number; sales: number; audience: number; perHead: number | null };
};
export type ItemInput = { name: string; unit: string; price: number; kind?: Kind; madeFrom?: string | null; makes?: string };
/** For an item on the list, or a new one. */
export type PurchaseInput = { date: string; itemId?: string; newItem?: ItemInput; qty: string; amount: number; note: string };
/** Typed numbers stay as text. An empty opening is the day before's closing, and an empty closing what should be left. */
export type StockInput = { itemId: string; opening: string; received: string; sold: string; wasted: string; closing: string };

export type DayView = {
  date: string;
  today: string;
  /** A multiplex: a usual show's start time can be moved, such as for a long movie. */
  multiplex: boolean;
  theatre: TheatreRef;
  /** The theatre's cash book on this day. */
  cash: Cash;
  /** When someone said every show at this theatre was in. */
  closedAt: string | null;
  /** Null with no movie playing, and from an older server. */
  week?: WeekFigures | null;
  screens: DayScreen[];
  movies: DayMovie[];
  upcoming: Upcoming[];
};

/** One movie with shows entered at a theatre today, summed up for the report list. */
export type MovieSummary = Totals & {
  id: string;
  name: string;
  language: string;
  dayName: string | null;
  shows: number;
  sentBack: number;
};
/** A show that needs something done: where it is, so one tap opens it. */
type ShowRef = {
  theatreId: string;
  theatreName: string;
  date: string;
  screenId: string;
  screenName: string;
  slotKey: string;
  label: string;
};
export type ShowToDo = ShowRef & {
  id: string;
  movieId: string;
  movieName: string;
  note: string;
  noteBy: string | null;
  /** Why it didn't run, or null when it did. */
  reason: string | null;
  enteredBy: string;
  tickets: number;
  income: number;
};

/** A show that has started with nothing entered for it, and the movie it most likely was. */
export type ShowToFill = ShowRef & { time: string; movieId: string | null; movieName: string | null };

export type TodayOverview = {
  today: string;
  /** The day shown: today, or the one asked for. An older server leaves it out. */
  date?: string;
  /** For a manager: shows an admin sent back, from any day. */
  sentBack: ShowToDo[];
  /** For an admin: the oldest shows waiting for approval, and how many there are in all. */
  waiting: ShowToDo[];
  waitingCount: number;
  /** For a manager: shows that have started and aren't entered yet, from the last week, oldest first. */
  toEnter: ShowToFill[];
  /** How many there are in all. An older server leaves it out. */
  toEnterCount?: number;
  theatres: (Totals & {
    theatre: TheatreRef;
    date: string;
    /** Tickets sold: the audience. */
    tickets?: number;
    week?: WeekFigures | null;
    /** Movies whose shows can be entered today. */
    running: number;
    /** Show times today, across every screen. */
    slots: number;
    done: number;
    sentBack: number;
    closedAt: string | null;
    movies: MovieSummary[];
    upcoming: Upcoming[];
  })[];
};

export type HistoryDay = Totals & {
  date: string;
  shows: number;
  closed: boolean;
  status: "SENT_BACK" | "APPROVED" | "PENDING";
  movies: { name: string; dayName: string | null }[];
};

export type EntryInput = {
  movieId: string;
  date: string;
  screenId: string;
  slotKey: string;
  label?: string;
  time?: string;
  isExtra?: boolean;
  /** Why a usual show started at another time. Needed whenever its time moves. */
  timeReason?: string;
  /** Why it didn't run. A show that didn't run sold nothing. */
  didNotRun?: string;
  /** The price isn't sent: the server uses the admin's. */
  tickets?: { item: string; qty: number }[];
  is3d?: boolean;
  canteen?: number;
  parking?: number;
  /** How many of each parked. With any, the server works parking out at the theatre's rates. */
  vehicles?: Record<VehicleKey, number>;
  other?: number;
  /** How much of all this was paid online, and where it came in. */
  onlineBy?: OnlineBy;
};

export const api = {
  requestCode: (phone: string) => request<{ ok: true; devCode?: string }>("/auth/request-code", send("POST", { phone })),
  verifyCode: (phone: string, code: string) => request<{ token: string }>("/auth/verify-code", send("POST", { phone, code })),
  signIn: (username: string, password: string) => request<{ token: string }>("/auth/sign-in", send("POST", { username, password })),
  signOut: () => request<{ ok: true }>("/auth/sign-out", send("POST", {})),
  me: () => request<Me>("/me"),
  /** Today at every theatre, or another day. */
  today: (date?: string) => request<TodayOverview>(date ? `/today?date=${date}` : "/today"),
  day: (theatreId: string, date: string) => request<DayView>(`/theatres/${theatreId}/day?date=${date}`),
  /** The seat classes a new show of this movie starts with, at the admin's prices. */
  tickets: (theatreId: string, movieId: string) =>
    request<{ tickets: TicketLine[]; parking: ParkingRates }>(`/theatres/${theatreId}/tickets?movieId=${encodeURIComponent(movieId)}`),
  saveEntry: (theatreId: string, input: EntryInput) => request<{ ok: true }>(`/theatres/${theatreId}/entries`, send("PUT", input)),
  /** Clears a show, such as one entered under the wrong movie. */
  removeEntry: (theatreId: string, input: { movieId: string; date: string; screenId: string; slotKey: string }) =>
    request<{ ok: true }>(`/theatres/${theatreId}/entries`, send("DELETE", input)),
  /** An admin approving a show, sending it back with a note, or reopening an approved one. */
  decide: (action: "approve" | "send_back" | "reopen", id: string, note = "") =>
    request<{ changed: number }>("/shows/decide", send("POST", { action, ids: [id], note })),
  /** One day of a theatre's cash book. */
  cashBook: (theatreId: string, date: string) => request<CashBook>(`/theatres/${theatreId}/cash-book?date=${date}`),
  addMoneyOut: (theatreId: string, input: MoneyOutInput) => request<{ ok: true }>(`/theatres/${theatreId}/money-out`, send("POST", input)),
  correctMoneyOut: (theatreId: string, id: string, input: MoneyOutInput) =>
    request<{ ok: true }>(`/theatres/${theatreId}/money-out/${id}`, send("PUT", input)),
  removeMoneyOut: (theatreId: string, id: string) => request<{ ok: true }>(`/theatres/${theatreId}/money-out/${id}`, send("DELETE", {})),
  /** One day of a theatre's canteen book, and changing it. */
  canteen: (theatreId: string, date: string) => request<CanteenDay>(`/theatres/${theatreId}/canteen?date=${date}`),
  saveCanteen: (theatreId: string, date: string, items: StockInput[]) =>
    request<{ ok: true }>(`/theatres/${theatreId}/canteen`, send("PUT", { date, items })),
  addCanteenItem: (theatreId: string, input: ItemInput) => request<{ id: string }>(`/theatres/${theatreId}/canteen/items`, send("POST", input)),
  /** Gives the canteen the usual list. */
  addStandardItems: (theatreId: string) => request<{ added: number }>(`/theatres/${theatreId}/canteen/standard`, send("POST", {})),
  editCanteenItem: (theatreId: string, id: string, input: ItemInput) =>
    request<{ ok: true }>(`/theatres/${theatreId}/canteen/items/${id}`, send("PUT", input)),
  removeCanteenItem: (theatreId: string, id: string) => request<{ ok: true }>(`/theatres/${theatreId}/canteen/items/${id}`, send("DELETE", {})),
  addPurchase: (theatreId: string, input: PurchaseInput) => request<{ ok: true }>(`/theatres/${theatreId}/canteen/purchases`, send("POST", input)),
  editPurchase: (theatreId: string, id: string, input: PurchaseInput) =>
    request<{ ok: true }>(`/theatres/${theatreId}/canteen/purchases/${id}`, send("PUT", input)),
  removePurchase: (theatreId: string, id: string) => request<{ ok: true }>(`/theatres/${theatreId}/canteen/purchases/${id}`, send("DELETE", {})),
  /** Closes the day for every movie at the theatre. */
  closeDay: (theatreId: string, date: string) =>
    request<{ ok: true }>(`/theatres/${theatreId}/close-day`, send("POST", { date })),
  history: (theatreId: string) => request<{ today: string; days: HistoryDay[] }>(`/theatres/${theatreId}/history`),
};

/** The theatre has dealt with this show: sent what it sold, or said it didn't run. */
export const isDone = (s: ShowStatus) => s === "SUBMITTED" || s === "APPROVED" || s === "DID_NOT_RUN";

/** Adds up what shows collected. */
export const sumOf = (list: Totals[]): Totals =>
  list.reduce(
    (n, s) => ({
      ticketTotal: n.ticketTotal + s.ticketTotal,
      ticketGst: n.ticketGst + s.ticketGst,
      ticketNett: n.ticketNett + s.ticketNett,
      canteenTotal: n.canteenTotal + s.canteenTotal,
      parkingTotal: n.parkingTotal + s.parkingTotal,
      otherTotal: n.otherTotal + s.otherTotal,
      income: n.income + s.income,
    }),
    { ticketTotal: 0, ticketGst: 0, ticketNett: 0, canteenTotal: 0, parkingTotal: 0, otherTotal: 0, income: 0 },
  );

/** Tickets sold across these shows: the audience. */
export const audienceOf = (shows: Pick<ShowSales, "tickets">[]) =>
  shows.reduce((n, s) => n + s.tickets.reduce((m, l) => m + (Number(l.qty) || 0), 0), 0);

/** Several theatres' weeks as one: their figures added up, from the earliest first day. Null if any is missing. */
export function weekLine(weeks: (WeekFigures | null | undefined)[]): WeekFigures | null {
  const list = weeks.filter((w): w is WeekFigures => !!w);
  if (!list.length || list.length < weeks.length) return null;
  const add = (pick: (w: WeekFigures) => number) => Math.round(list.reduce((n, w) => n + pick(w), 0) * 100) / 100;
  return {
    gross: add((w) => w.gross),
    nett: add((w) => w.nett),
    from: list.map((w) => w.from).sort()[0],
    numbers: [...new Set(list.flatMap((w) => w.numbers))].sort((a, b) => a - b),
  };
}
