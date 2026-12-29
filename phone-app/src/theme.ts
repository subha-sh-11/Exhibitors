// The admin dashboard's design tokens (website/src/app/globals.css, light theme).
// Keep the two in step so the app and the dashboard read as one product.

/** The app's one colour, blue, with its darker shades and a soft tint. The website uses the same blue. */
const a = { fill: "#2563EB", pressed: "#1D4ED8", text: "#1D4ED8", soft: "#EAF1FF", softInk: "#1E3A8A", ring: "37,99,235", poster: ["#3B82F6", "#2563EB", "#1E40AF"], field: "#F7FAFF", fieldLine: "#B9CCF3" } as const;

export const colors = {
  bg: "#EDF0F5", // a clear grey, so every white card stands apart from it
  surface: "#FFFFFF",
  surface2: "#F3F5F8",
  surface3: "#EAEEF3",
  ink: "#1A2230",
  body: "#1A2230",
  muted: "#5F6B7C",
  faint: "#8A93A0",
  separator: "#DDE3EC",
  lineStrong: "#CDD4DE",
  accent: a.fill as string, // fills: buttons, marks
  accentPressed: a.pressed as string,
  accentText: a.text as string, // text and icons on a light surface
  accentSoft: a.soft as string,
  accentSoftInk: a.softInk as string,
  success: "#15803D",
  successSoft: "#E6F5EB",
  info: "#1D4ED8",
  infoSoft: "#E8EEFC",
  quiet: "#9A5B00", // "didn't run"
  quietSoft: "#FCF1DA",
  danger: "#B42318",
  dangerSoft: "#FCE8E6",
  inputBg: "#F3F5F8",
  // A box to type in: a faint blue, so it stands out as the thing to fill.
  fieldFill: a.field as string,
  fieldLine: a.fieldLine as string,
  focus: a.fill as string,
};

/** The dashboard's poster gradient, in the app's colour. */
export const poster = {
  colors: a.poster,
  locations: [0, 0.6, 1] as const,
  start: { x: 0, y: 0 },
  end: { x: 1, y: 1 },
};

export const radius = { sm: 8, md: 10, card: 12, lg: 16 };
export const space = (n: number) => n * 4;
export const hairline = 1;

export const shadow = { boxShadow: "0px 1px 2px rgba(26,34,48,0.08), 0px 6px 20px -8px rgba(26,34,48,0.16)" };
/** Border and ring on a focused input. */
export const focusRing = { borderColor: colors.focus, boxShadow: `0px 0px 0px 3px rgba(${a.ring},0.25)` };

/** A heading on a soft blue block with a blue bar down its left, so each part of a screen is easy to find. */
export const blockHead = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  justifyContent: "space-between" as const,
  backgroundColor: colors.accentSoft,
  borderLeftWidth: 4,
  borderLeftColor: colors.accent,
  borderRadius: radius.sm,
  paddingVertical: space(2),
  paddingHorizontal: space(3),
  marginBottom: space(2.5),
};

// Money and counts line up in columns.
export const tabular = { fontVariant: ["tabular-nums" as const] };

export const font = "Inter";

// On the large side: managers read these at a glance, often in a busy foyer.
export const type = {
  largeTitle: { fontFamily: font, fontSize: 24, color: colors.ink, fontWeight: "700" as const, letterSpacing: -0.44 },
  title: { fontFamily: font, fontSize: 17, color: colors.ink, fontWeight: "700" as const, letterSpacing: -0.16 },
  body: { fontFamily: font, fontSize: 16, color: colors.ink, fontWeight: "400" as const },
  strong: { fontFamily: font, fontSize: 16, color: colors.ink, fontWeight: "600" as const },
  sub: { fontFamily: font, fontSize: 14, color: colors.muted, fontWeight: "400" as const },
  caption: { fontFamily: font, fontSize: 13, color: colors.muted, fontWeight: "400" as const },
  eyebrow: {
    fontFamily: font,
    fontSize: 12,
    color: colors.muted,
    fontWeight: "600" as const,
    letterSpacing: 0.77,
    textTransform: "uppercase" as const,
  },
};

export const blockHeadText = { ...type.title, fontSize: 16, color: colors.accentSoftInk };
