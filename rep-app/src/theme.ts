// The admin dashboard's design tokens (admin/src/app/globals.css, light theme).
// Keep the two in step so the app and the dashboard read as one product.
export const colors = {
  bg: "#F7F6F3",
  surface: "#FFFFFF",
  surface2: "#F3F1ED",
  surface3: "#EAE7E2",
  ink: "#1B1A18",
  body: "#1B1A18",
  muted: "#67635D",
  faint: "#9A958E",
  separator: "#E8E5E0",
  lineStrong: "#D2CEC7",
  accent: "#E4560D", // fills: buttons, marks
  accentPressed: "#C9470A",
  accentText: "#BF420B", // text and icons on a light surface
  accentSoft: "#FFF1E6",
  accentSoftInk: "#9A3412",
  success: "#15803D",
  successSoft: "#E6F5EB",
  info: "#1D4ED8",
  infoSoft: "#E8EEFC",
  quiet: "#9A5B00", // "didn't run"
  quietSoft: "#FCF1DA",
  danger: "#B42318",
  dangerSoft: "#FCE8E6",
  inputBg: "#F3F1ED",
  focus: "#E4560D",
};

/** The dashboard's orange poster gradient. */
export const poster = {
  colors: ["#F97316", "#D9480F", "#C2410C"] as const,
  locations: [0, 0.6, 1] as const,
  start: { x: 0, y: 0 },
  end: { x: 1, y: 1 },
};

export const radius = { sm: 8, md: 10, card: 12, lg: 16 };
export const space = (n: number) => n * 4;
export const hairline = 1;

export const shadow = { boxShadow: "0px 1px 2px rgba(27,26,24,0.04), 0px 6px 20px -8px rgba(27,26,24,0.10)" };
/** Border and ring on a focused input. */
export const focusRing = { borderColor: colors.focus, boxShadow: "0px 0px 0px 3px rgba(228,86,13,0.25)" };

// Money and counts line up in columns.
export const tabular = { fontVariant: ["tabular-nums" as const] };

export const font = "Inter";

export const type = {
  largeTitle: { fontFamily: font, fontSize: 22, color: colors.ink, fontWeight: "700" as const, letterSpacing: -0.44 },
  title: { fontFamily: font, fontSize: 16, color: colors.ink, fontWeight: "700" as const, letterSpacing: -0.16 },
  body: { fontFamily: font, fontSize: 14, color: colors.ink, fontWeight: "400" as const },
  strong: { fontFamily: font, fontSize: 14, color: colors.ink, fontWeight: "600" as const },
  sub: { fontFamily: font, fontSize: 13, color: colors.muted, fontWeight: "400" as const },
  caption: { fontFamily: font, fontSize: 12, color: colors.muted, fontWeight: "400" as const },
  eyebrow: {
    fontFamily: font,
    fontSize: 11,
    color: colors.muted,
    fontWeight: "600" as const,
    letterSpacing: 0.77,
    textTransform: "uppercase" as const,
  },
};
