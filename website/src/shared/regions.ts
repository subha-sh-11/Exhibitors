// The regions the theatres are in, and the states those are in. Every theatre is in one region.

export const REGIONS = ["Telangana", "Andhra Pradesh", "Kurnool", "Eluru"] as const;
export type Region = (typeof REGIONS)[number];

export const isRegion = (v: unknown): v is Region => REGIONS.includes(v as Region);

export const STATES = ["Telangana", "Andhra Pradesh"] as const;
export type State = (typeof STATES)[number];

export const isState = (v: unknown): v is State => STATES.includes(v as State);

/** Kurnool and Eluru are in Andhra Pradesh. */
export const stateOf = (region: string): State => (region === "Telangana" ? "Telangana" : "Andhra Pradesh");

export const regionsIn = (state: State): Region[] => REGIONS.filter((r) => stateOf(r) === state);
