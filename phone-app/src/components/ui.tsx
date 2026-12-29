import { Ionicons } from "@expo/vector-icons";
import { Children, Fragment, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { blockHead, blockHeadText, colors, hairline, radius, shadow, space, type } from "../theme";

/** A grouped block of rows, like a settings screen. */
export function Section({
  title,
  footer,
  children,
  style,
  separated,
}: {
  title?: string;
  footer?: ReactNode;
  children: ReactNode;
  style?: ViewStyle;
  /** Each row in its own card with space between, instead of one grouped block. */
  separated?: boolean;
}) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.section, style]}>
      {title ? (
        <View style={blockHead}>
          <Text style={blockHeadText}>{title}</Text>
        </View>
      ) : null}
      {separated ? (
        <View style={{ gap: space(2.5) }}>
          {items.map((child, i) => (
            <View key={i} style={styles.group}>
              {child}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.group}>
          {items.map((child, i) => (
            <Fragment key={i}>
              {i > 0 ? <View style={styles.divider} /> : null}
              {child}
            </Fragment>
          ))}
        </View>
      )}
      {typeof footer === "string" ? <Text style={styles.sectionFooter}>{footer}</Text> : footer}
    </View>
  );
}

/** One row in a Section. */
export function Row({
  title,
  subtitle,
  right,
  left,
  onPress,
  chevron = true,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  left?: ReactNode;
  onPress?: () => void;
  /** Hide the arrow for rows that select something in place (radio lists). */
  chevron?: boolean;
}) {
  const content = (
    <>
      {left}
      <View style={{ flex: 1 }}>
        {typeof title === "string" ? <Text style={type.strong}>{title}</Text> : title}
        {subtitle ? (
          typeof subtitle === "string" ? <Text style={[type.sub, { marginTop: 2 }]}>{subtitle}</Text> : subtitle
        ) : null}
      </View>
      {typeof right === "string" ? <Text style={type.sub}>{right}</Text> : right}
      {onPress && chevron ? <Ionicons name="chevron-forward" size={18} color={colors.faint} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface2 }]}>
      {content}
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  loading,
  disabled,
  variant = "primary",
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "plain";
}) {
  const primary = variant === "primary";
  const off = disabled && !loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        primary ? (pressed ? styles.btnPrimaryPressed : styles.btnPrimary) : pressed ? styles.btnPlainPressed : styles.btnPlain,
        off && { opacity: primary ? 0.45 : 0.5 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? "#fff" : colors.accentText} />
      ) : (
        <Text style={[styles.btnText, { color: primary ? "#fff" : colors.ink }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.muted} />
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.center}>
      <Text style={[type.body, { color: colors.danger, textAlign: "center" }]}>{message}</Text>
      <View style={{ marginTop: space(3) }}>
        <Button title="Try again" variant="plain" onPress={onRetry} />
      </View>
    </View>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={styles.center}>
      <Text style={[type.body, { textAlign: "center" }]}>{title}</Text>
      {hint ? <Text style={[type.sub, { textAlign: "center", marginTop: space(1.5) }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginHorizontal: space(4), marginTop: space(5) },
  sectionFooter: { ...type.caption, marginTop: space(2), lineHeight: 18 },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.separator,
    overflow: "hidden",
    ...shadow,
  },
  divider: { height: hairline, backgroundColor: colors.separator, marginLeft: space(4) },
  row: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    paddingVertical: space(2.5),
    paddingHorizontal: space(4),
  },
  btn: { height: 46, borderRadius: radius.md, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: space(4) },
  btnPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  btnPrimaryPressed: { backgroundColor: colors.accentPressed, borderColor: colors.accentPressed },
  btnPlain: { backgroundColor: colors.surface, borderColor: colors.lineStrong },
  btnPlainPressed: { backgroundColor: colors.surface2, borderColor: colors.lineStrong },
  btnText: { ...type.strong, fontSize: 14.5 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: space(8) },
});
