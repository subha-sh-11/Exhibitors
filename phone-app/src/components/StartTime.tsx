import { useState } from "react";
import { Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { clock, shortDay } from "../format";
import { useT } from "../i18n";
import { colors, font, radius, space, type } from "../theme";
import { Chip, shiftText, TimeChooser } from "./TimeChooser";
import { Button, Row, Section } from "./ui";

// The usual reasons a show starts at another time; anything else is typed.
const TIME_REASONS = ["Long movie", "Theatre changed the timings"];

/**
 * A multiplex show's start time: the usual one, or another set with taps, with the reason, such
 * as for a long movie. A time moved the day before comes back already filled in.
 */
export function StartTime(props: {
  locked: boolean;
  usualTime: string;
  time: string;
  moved: boolean;
  from: string | null;
  open: boolean;
  reason: string;
  onOpen: () => void;
  onTime: (hhmm: string) => void;
  onReason: (v: string) => void;
  onUsual: () => void;
}) {
  const t = useT();
  const usual = clock(props.usualTime);
  const [other, setOther] = useState(() => !!props.reason && !TIME_REASONS.includes(props.reason));
  const summary = props.moved
    ? [shiftText(props.time, props.usualTime), props.from ? `same as ${shortDay(props.from)}` : null, props.reason.trim() || null]
        .filter(Boolean)
        .join(" · ")
    : "The usual time";
  if (props.locked || !props.open) {
    return (
      <Section title={t("Start time")}>
        <Row
          title={clock(props.time)}
          subtitle={summary}
          chevron={false}
          onPress={props.locked ? undefined : props.onOpen}
          right={props.locked ? undefined : <Text style={styles.change}>Change</Text>}
        />
      </Section>
    );
  }
  return (
    <Section title={t("Start time")} footer={`The usual time is ${usual}. Change it only if this show started at another time, such as for a long movie.`}>
      <View style={styles.box}>
        <TimeChooser value={props.time} usualTime={props.usualTime} onChange={props.onTime} />
        {props.moved ? (
          <View style={{ gap: space(1.5) }}>
            <Text style={type.caption}>Why did the time change?</Text>
            <View style={styles.reasons}>
              {TIME_REASONS.map((r) => (
                <Chip
                  key={r}
                  label={r}
                  size="fit"
                  on={!other && props.reason === r}
                  onPress={() => {
                    setOther(false);
                    props.onReason(r);
                  }}
                />
              ))}
              <Chip
                label="Other reason"
                size="fit"
                on={other}
                onPress={() => {
                  setOther(true);
                  if (TIME_REASONS.includes(props.reason)) props.onReason("");
                }}
              />
            </View>
            {other ? (
              <TextInput
                value={props.reason}
                onChangeText={props.onReason}
                placeholder="What changed?"
                placeholderTextColor={colors.faint}
                maxLength={200}
                style={styles.input}
                accessibilityLabel="Why did the time change?"
                autoFocus
              />
            ) : null}
          </View>
        ) : null}
        {props.moved ? (
          <Button
            title={`Use the usual time, ${usual}`}
            variant="plain"
            onPress={() => {
              setOther(false);
              props.onUsual();
            }}
          />
        ) : null}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  change: { ...type.strong, color: colors.accentText, backgroundColor: colors.accentSoft, paddingHorizontal: space(3.5), paddingVertical: space(1.5), borderRadius: 99, overflow: "hidden" },
  box: { padding: space(3), gap: space(3) },
  reasons: { flexDirection: "row", flexWrap: "wrap", gap: space(1.5) },
  input: {
    height: 46,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.fieldLine,
    backgroundColor: colors.fieldFill,
    paddingHorizontal: space(3),
    fontFamily: font,
    fontSize: 14,
    color: colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
  },
});
