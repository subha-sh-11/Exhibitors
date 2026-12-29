import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { api } from "../api";
import { Button, ErrorState, Loading, Row, Section } from "../components/ui";
import { clock, parseClock } from "../format";
import { useT } from "../i18n";
import { showTarget, type ScreenProps } from "../navigation";
import { colors, focusRing, font, radius, space, type } from "../theme";
import { useLoad } from "../useLoad";

function Field({ label, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.faint}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, focused && focusRing]}
        {...props}
      />
    </View>
  );
}

export default function AddShowScreen({ navigation, route }: ScreenProps<"AddShow">) {
  const t = useT();
  const { theatreId, date, screenId } = route.params;
  const { data, error, reload } = useLoad(() => api.day(theatreId, date), `${theatreId}|${date}`);
  const [chosen, setChosen] = useState<string | null>(screenId ?? null);
  const [typedName, setTypedName] = useState<string | null>(null);
  const [time, setTime] = useState("");

  const screens = data?.screens ?? [];
  const canEnter = !!data?.movies.some((m) => m.canEnter);

  const picked = chosen ?? screens[0]?.id ?? null;
  const name = typedName ?? `Extra show ${screens.flatMap((s) => s.shows).filter((s) => s.isExtra).length + 1}`;

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  if (!canEnter || !screens.length) return <ErrorState message="No movie was open on this day." onRetry={reload} />;

  const parsed = parseClock(time);
  const timeError = time.trim() && !parsed ? "Write the time like 10:45 PM." : "";

  // Nothing is saved yet: the show is created when its figures are sent. The movie comes next.
  const next = () => {
    if (!picked || !parsed || !name.trim()) return;
    navigation.replace(
      ...showTarget(
        { theatreId, date, screenId: picked, slotKey: `extra-${Date.now().toString(36)}`, draft: { label: name.trim(), time: parsed } },
        data.movies
      )
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>
          For a show beyond the usual timings, like a late-night or special screening. Next you&apos;ll select its movie, if more than one is running, and enter what it sold.
        </Text>

        <Section title={t("Screen")}>
          {screens.map((s) => {
            const on = picked === s.id;
            return (
              <Row
                key={s.id}
                title={s.name}
                onPress={() => setChosen(s.id)}
                chevron={false}
                right={<Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={20} color={on ? colors.accent : colors.lineStrong} />}
              />
            );
          })}
        </Section>

        <View style={styles.fields}>
          <Field label={t("Show name")} value={name} onChangeText={setTypedName} maxLength={60} />
          <Field
            label={t("Start time")}
            value={time}
            onChangeText={setTime}
            placeholder="e.g. 10:45 PM"
            autoCapitalize="characters"
            returnKeyType="done"
            onSubmitEditing={next}
          />
        </View>
        <Text style={[styles.hint, timeError ? { color: colors.danger } : null]}>
          {timeError || (parsed ? `Starts at ${clock(parsed)}.` : " ")}
        </Text>

        <View style={{ marginHorizontal: space(4), marginTop: space(4) }}>
          <Button title={t("Continue")} onPress={next} disabled={!picked || !name.trim() || !parsed} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  intro: { ...type.sub, marginHorizontal: space(4), marginTop: space(4), lineHeight: 19 },
  fields: { flexDirection: "row", gap: space(3), marginHorizontal: space(4), marginTop: space(5) },
  label: { ...type.caption, fontSize: 12.5, fontWeight: "600", color: colors.ink, marginBottom: space(1.5) },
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
  hint: { ...type.caption, marginHorizontal: space(4), marginTop: space(2) },
});
