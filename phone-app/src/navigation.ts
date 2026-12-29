import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { CompositeScreenProps, NavigatorScreenParams } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { CanteenItemRef, CanteenPurchase, MoneyOut } from "./api";

// Bottom tabs: the three main sections.
export type TabParamList = {
  TodayTab: undefined;
  ReportTab: undefined;
  HistoryTab: undefined;
  ProfileTab: undefined;
};

// Stack above the tabs: detail screens open over the tab bar.
export type RootStackParamList = {
  Login: undefined;
  Help: undefined;
  Tabs: NavigatorScreenParams<TabParamList>;
  // Theatre → its screens (a multiplex) → a screen's show times → the movie, when more than one is
  // running → what it sold.
  Theatre: { theatreId: string; date: string };
  ScreenShows: { theatreId: string; screenId: string; date: string };
  PickMovie: {
    theatreId: string;
    date: string;
    screenId: string;
    slotKey: string;
    draft?: { label: string; time: string };
  };
  // A show is identified by movie, theatre, date, screen and slot. A draft is an extra show not saved yet.
  ShowEntry: {
    theatreId: string;
    movieId: string;
    date: string;
    screenId: string;
    slotKey: string;
    draft?: { label: string; time: string };
  };
  AddShow: { theatreId: string; date: string; screenId?: string };
  CashBook: { theatreId: string; date: string };
  // With an entry, it's corrected or removed instead of a new one added.
  MoneyOut: { theatreId: string; date: string; entry?: MoneyOut };
  // The canteen book: one day of every item's stock. A purchase or item passed in is changed or removed.
  Canteen: { theatreId: string; date: string };
  CanteenPurchase: { theatreId: string; date: string; items: CanteenItemRef[]; purchase?: CanteenPurchase };
  CanteenItem: { theatreId: string; item?: CanteenItemRef; raw: CanteenItemRef[] };
  // movieId shows one movie's day; without it, every movie at the theatre.
  DaySummary: { theatreId: string; date: string; movieId?: string };
};

/** A show time to open. draft is an extra show not saved yet. */
type ShowTime = RootStackParamList["PickMovie"];

/** Where a show time opens: with only one movie running, that's the movie, so there's nothing to choose. */
export function showTarget(
  show: ShowTime,
  movies: { id: string; canEnter: boolean }[]
): ["ShowEntry", RootStackParamList["ShowEntry"]] | ["PickMovie", ShowTime] {
  const open = movies.filter((m) => m.canEnter);
  return open.length === 1 ? ["ShowEntry", { ...show, movieId: open[0].id }] : ["PickMovie", show];
}

export type ScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, T>;

export type TabProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;
