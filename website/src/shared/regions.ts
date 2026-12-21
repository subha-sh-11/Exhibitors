// The regions the theatres are in. Every theatre is in one of them.

export const REGIONS = ["Telangana", "Andhra Pradesh", "Kurnool", "Eluru"] as const;
export type Region = (typeof REGIONS)[number];

export const isRegion = (v: unknown): v is Region => REGIONS.includes(v as Region);
