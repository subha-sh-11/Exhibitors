// The ways the Reports page adds up the shows: by state, region, theatre or movie.

import { ONLINE } from "./lines.ts";

const KEPT_IN = { edc: "onlineEdc", viben: "onlineViben", zomato: "onlineZomato", other: "onlineOther" } as const;

export const VIEWS = ["state", "region", "theatre", "movie"] as const;
export type View = (typeof VIEWS)[number];

export const isView = (v: unknown): v is View => VIEWS.includes(v as View);

/** The ways shows were paid online, with where a report row keeps each. */
export const ONLINE_IN = ONLINE.map((o) => [o.title, KEPT_IN[o.key]] as const);

/** What one row is, as a column heading and a sheet name. */
export const VIEW_TITLE: Record<View, string> = { state: "State", region: "Region", theatre: "Theatre", movie: "Movie" };

/** Opening a row shows what's inside it: a state's regions, a region's theatres, a theatre's movies, a movie's theatres. */
export const OPENS_TO: Record<View, View> = { state: "region", region: "theatre", theatre: "movie", movie: "theatre" };
