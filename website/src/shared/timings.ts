// A theatre's show timings, and the ones a new theatre starts with.

export type Timing = { key: string; label: string; time: string }; // time is HH:MM, 24-hour

export const DEFAULT_TIMINGS: Timing[] = [
  { key: "morning", label: "Morning show", time: "11:00" },
  { key: "matinee", label: "Matinee", time: "14:00" },
  { key: "first", label: "First show", time: "18:00" },
  { key: "second", label: "Second show", time: "21:00" },
];
