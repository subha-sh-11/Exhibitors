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
    `${API_URL}/api/rep${path}`,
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
  /** A theatre manager signs in with a code; a representative can also use a password. Both send their theatres' shows. */
  rep: { id: string; name: string; phone: string; kind: "rep" | "manager" };
  company: string;
  /** Today's date in India, from the server. */
  today: string;
  /** Who to call at the office. Null until the office sets it. */
  office: { name: string; phone: string } | null;
  theatres: TheatreRef[];
};

/** OPEN: to enter. SUBMITTED: entered, waiting for the office. SENT_BACK: the office wants a fix. */
export type ShowStatus = "OPEN" | "SUBMITTED" | "APPROVED" | "SENT_BACK" | "DID_NOT_RUN";

export type ItemLine = { item: string; price: number | null; qty: number | null };
/** slots are the theatre's parking spaces for this vehicle, set by the office. */
export type ParkingLine = { type: string; rate: number | null; vehicles: number | null; slots: number | null };
/** What one show sold. For tickets, item is the seat class and the price includes GST. other is anything else the theatre charges for. */
export type ShowLines = { tickets: ItemLine[]; canteen: ItemLine[]; parking: ParkingLine[]; other: ItemLine[] };
/** income is everything the show collected. ticketTotal includes GST, and ticketGst is the GST in it. */
export type Totals = { ticketTotal: number; ticketGst: number; canteenTotal: number; parkingTotal: number; otherTotal: number; income: number };

/**
 * A theatre's tickets in the week the movies there are in, up to the day shown. Gross is what the
 * tickets sold for, nett that less GST. numbers are the weeks running, such as [2], or [1, 5] for two movies.
 */
export type WeekFigures = { gross: number; nett: number; from: string; numbers: number[] };

/** A show time on a screen. The movie is null until the rep picks one. */
export type Slot = ShowLines &
  Totals & {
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
    status: ShowStatus;
    /** Set when the show didn't run. */
    reason: string | null;
    /** The office's note when it sent the show back. */
    note: string | null;
    /** Who wrote the note, when the office has their name. */
    noteBy: string | null;
    movieId: string | null;
    movieName: string | null;
  };

export type DayScreen = { id: string; name: string; seats: number; shows: Slot[] };

/** A movie the rep can choose for a show. shows has only those already entered for it. */
export type DayMovie = {
  id: string;
  name: string;
  language: string;
  /** Premiere, Day 1, Day 2… Null when the office hasn't set a release date. */
  dayName: string | null;
  /** False once it's finished, so it can't be chosen for a new show. */
  canEnter: boolean;
  shows: Slot[];
  /** Shows whose start time was moved on this movie's latest earlier day here, to start from again. */
  movedTimes: { screenId: string; slotKey: string; time: string; reason: string; date: string }[];
};

export type Upcoming = { id: string; name: string; language: string; opensOn: string | null; settingUp: boolean };

export type DayView = {
  date: string;
  today: string;
  /** A multiplex: the rep can move a usual show's start time, such as for a long movie. */
  multiplex: boolean;
  theatre: TheatreRef;
  /** When the rep said every show at this theatre was in. */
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
/** A show waiting for the rep: where it is, so one tap opens it. */
type ShowRef = {
  theatreId: string;
  theatreName: string;
  date: string;
  screenId: string;
  screenName: string;
  slotKey: string;
  label: string;
};
export type SentBackShow = ShowRef & { movieId: string; movieName: string; note: string; noteBy: string | null };

export type TodayOverview = {
  today: string;
  /** The day shown: today, or the one asked for. An older server leaves it out. */
  date?: string;
  /** Sent back by the office, from any day. */
  sentBack: SentBackShow[];
  /** Started on the day and not entered yet. */
  toEnter: (ShowRef & { time: string | null })[];
  theatres: (Totals & {
    theatre: TheatreRef;
    date: string;
    /** Tickets sold: the audience. */
    tickets?: number;
    week?: WeekFigures | null;
    /** Movies the rep can enter today. */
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
  /** Why it didn't run. A show that didn't run has no lines. */
  didNotRun?: string;
  tickets?: ItemLine[];
  canteen?: ItemLine[];
  parking?: ParkingLine[];
  other?: ItemLine[];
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
  /** What a new show of this movie starts with: the theatre's items at their latest prices, with no counts. */
  lines: (theatreId: string, movieId: string) =>
    request<ShowLines>(`/theatres/${theatreId}/lines?movieId=${encodeURIComponent(movieId)}`),
  saveEntry: (theatreId: string, input: EntryInput) => request<{ ok: true }>(`/theatres/${theatreId}/entries`, send("PUT", input)),
  /** Clears a show, such as one entered under the wrong movie. */
  removeEntry: (theatreId: string, input: { movieId: string; date: string; screenId: string; slotKey: string }) =>
    request<{ ok: true }>(`/theatres/${theatreId}/entries`, send("DELETE", input)),
  /** Closes the day for every movie at the theatre. */
  closeDay: (theatreId: string, date: string) =>
    request<{ ok: true }>(`/theatres/${theatreId}/close-day`, send("POST", { date })),
  history: (theatreId: string) => request<{ today: string; days: HistoryDay[] }>(`/theatres/${theatreId}/history`),
};

/** The rep has dealt with this show: sent what it sold, or said it didn't run. */
export const isDone = (s: ShowStatus) => s === "SUBMITTED" || s === "APPROVED" || s === "DID_NOT_RUN";

/** Adds up what shows collected. */
export const sumOf = (list: Totals[]): Totals =>
  list.reduce(
    (n, s) => ({
      ticketTotal: n.ticketTotal + s.ticketTotal,
      // An older server doesn't send it.
      ticketGst: n.ticketGst + (s.ticketGst ?? 0),
      canteenTotal: n.canteenTotal + s.canteenTotal,
      parkingTotal: n.parkingTotal + s.parkingTotal,
      otherTotal: n.otherTotal + s.otherTotal,
      income: n.income + s.income,
    }),
    { ticketTotal: 0, ticketGst: 0, canteenTotal: 0, parkingTotal: 0, otherTotal: 0, income: 0 },
  );

/** Tickets sold across these shows: the audience. */
export const audienceOf = (shows: Pick<ShowLines, "tickets">[]) =>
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
