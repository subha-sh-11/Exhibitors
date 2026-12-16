import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { CompositeScreenProps, NavigatorScreenParams } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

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
  // Theatre → a screen's show times → the movie for that show → what it sold.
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
  // movieId shows one movie's day; without it, every movie at the theatre.
  DaySummary: { theatreId: string; date: string; movieId?: string };
};

export type ScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, T>;

export type TabProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;
