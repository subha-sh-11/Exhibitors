import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../auth";
import { Button } from "../components/ui";
import { colors, focusRing, font, poster, radius, space, type } from "../theme";

/** Input with its label above, like the dashboard's sign-in. */
function Field({ label, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.faint}
        style={[styles.input, focused && focusRing]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...props}
      />
    </View>
  );
}

// Chrome paints autofilled inputs light blue, but only behind the text box,
// which leaves a blue patch inside the field. Repaint autofill to the field colour.
if (Platform.OS === "web" && typeof document !== "undefined" && !document.getElementById("ce-autofill")) {
  const style = document.createElement("style");
  style.id = "ce-autofill";
  style.textContent = `input:-webkit-autofill, input:-webkit-autofill:hover, input:-webkit-autofill:focus {
    -webkit-box-shadow: 0 0 0 1000px transparent inset !important;
    box-shadow: 0 0 0 1000px transparent inset !important;
    -webkit-text-fill-color: ${colors.ink} !important;
    transition: background-color 9999s ease-out 0s;
  }`;
  document.head.appendChild(style);
}

export default function LoginScreen() {
  const { requestCode, verifyCode, signIn } = useAuth();
  const insets = useSafeAreaInsets();
  // Side by side on a wide screen, as on the dashboard; stacked on a phone.
  const wide = useWindowDimensions().width >= 820;
  const [step, setStep] = useState<"phone" | "code" | "password">("password");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () => {
    if (phone.replace(/\D/g, "").length < 10) return setError("Enter your 10-digit phone number.");
    void run(async () => {
      setDevCode(await requestCode(phone));
      setCode("");
      setStep("code");
    });
  };

  const checkCode = () => {
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code.");
    void run(() => verifyCode(phone, code));
  };

  const checkPassword = () => {
    if (!username.trim() || !password) return setError("Enter your username and password.");
    void run(() => signIn(username, password));
  };

  const show = (next: "phone" | "password") => {
    setStep(next);
    setError("");
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, flexDirection: wide ? "row" : "column" }}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {/* The dashboard's orange panel */}
          <LinearGradient
            {...poster}
            colors={poster.colors}
            locations={poster.locations}
            style={[styles.side, { paddingTop: insets.top + space(6) }, wide && styles.sideWide]}
          >
            <View style={styles.bulb} pointerEvents="none" />
            <View style={styles.logo}>
              <View style={styles.mark}>
                <Image source={require("../../assets/logo-mark.png")} style={styles.markImage} accessibilityIgnoresInvertColors />
              </View>
              <Text style={styles.brand}>Cine Exhibitors</Text>
            </View>
            <View style={{ marginTop: space(8) }}>
              <Text style={[styles.welcome, wide && { fontSize: 40, lineHeight: 46 }]}>Welcome back</Text>
              <Text style={styles.tagline}>Tickets, canteen and parking for every show</Text>
            </View>
          </LinearGradient>

          {/* The form */}
          <View style={[styles.main, { paddingBottom: insets.bottom + space(8) }, wide && styles.mainWide]}>
            <View style={styles.column}>
              <Text style={styles.heading}>{step === "code" ? "Enter the code" : "Sign in"}</Text>
              <Text style={[type.sub, { marginTop: space(1.5), lineHeight: 19 }]}>
                {step === "phone"
                  ? "Use the phone number the admin has for you. We'll send a 6-digit code."
                  : step === "password"
                    ? "For managers and admins. Use the username and password you were given."
                    : `We sent a code to ${phone}. It works for 5 minutes.`}
              </Text>

              <View style={{ gap: space(4), marginTop: space(5) }}>
                {step === "phone" ? (
                  <Field
                    label="Phone number"
                    value={phone}
                    onChangeText={(v) => {
                      setPhone(v.replace(/[^\d+ ]/g, ""));
                      if (error) setError("");
                    }}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    placeholder="98765 43210"
                    returnKeyType="go"
                    onSubmitEditing={sendCode}
                  />
                ) : step === "password" ? (
                  <>
                    <Field
                      label="Username"
                      value={username}
                      onChangeText={(v) => {
                        setUsername(v);
                        if (error) setError("");
                      }}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="username"
                      returnKeyType="next"
                    />
                    <Field
                      label="Password"
                      value={password}
                      onChangeText={(v) => {
                        setPassword(v);
                        if (error) setError("");
                      }}
                      secureTextEntry
                      autoCapitalize="none"
                      autoComplete="current-password"
                      returnKeyType="go"
                      onSubmitEditing={checkPassword}
                    />
                  </>
                ) : (
                  <Field
                    label="Code"
                    value={code}
                    onChangeText={(v) => {
                      setCode(v.replace(/\D/g, "").slice(0, 6));
                      if (error) setError("");
                    }}
                    keyboardType="number-pad"
                    autoComplete="one-time-code"
                    placeholder="6-digit code"
                    returnKeyType="go"
                    onSubmitEditing={checkCode}
                    autoFocus
                  />
                )}
              </View>

              {step === "code" && devCode ? (
                <Text style={styles.devCode}>Test mode, no SMS sent. Your code is {devCode}.</Text>
              ) : null}

              {error ? (
                <View style={styles.errorBox}>
                  <Text style={styles.error}>{error}</Text>
                </View>
              ) : null}

              <View style={{ marginTop: space(5), gap: space(2) }}>
                <Button
                  title={step === "phone" ? "Send code" : "Sign in"}
                  onPress={step === "phone" ? sendCode : step === "password" ? checkPassword : checkCode}
                  loading={busy}
                />
                {step === "code" ? (
                  <Button
                    title="Use a different number"
                    variant="plain"
                    onPress={() => show("phone")}
                    disabled={busy}
                  />
                ) : (
                  <Button
                    title={step === "phone" ? "Use my username" : "Use my phone number"}
                    variant="plain"
                    onPress={() => show(step === "phone" ? "password" : "phone")}
                    disabled={busy}
                  />
                )}
              </View>

              {step !== "code" ? (
                <Text style={styles.help}>No sign-in yet? Ask the admin to add you as a manager.</Text>
              ) : null}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  side: { paddingHorizontal: space(6), paddingBottom: space(7), overflow: "hidden" },
  sideWide: { flex: 1, justifyContent: "space-between", paddingHorizontal: space(14), paddingBottom: space(10) },
  bulb: {
    position: "absolute",
    right: -80,
    bottom: -120,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  logo: { flexDirection: "row", alignItems: "center", gap: space(3) },
  mark: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  markImage: { width: 34, height: 34 },
  brand: { ...type.title, fontSize: 18, color: "#FFFFFF" },
  welcome: { ...type.largeTitle, fontSize: 28, lineHeight: 32, color: "#FFFFFF" },
  tagline: { ...type.body, color: "rgba(255,255,255,0.88)", marginTop: space(2) },
  main: { flexGrow: 1, paddingTop: space(7), paddingHorizontal: space(6) },
  mainWide: { flex: 1, justifyContent: "center" },
  column: { width: "100%", maxWidth: 380, alignSelf: "center" },
  heading: { ...type.largeTitle, fontSize: 28, letterSpacing: -0.56 },
  label: { ...type.caption, fontSize: 12.5, fontWeight: "600", color: colors.ink, marginBottom: space(1.5) },
  input: {
    height: 46,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space(3),
    fontFamily: font,
    fontSize: 15,
    color: colors.ink,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
  },
  help: { ...type.caption, marginTop: space(5), lineHeight: 17, textAlign: "center" },
  devCode: { ...type.sub, color: colors.info, marginTop: space(3), lineHeight: 19 },
  errorBox: {
    marginTop: space(3),
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.sm,
    paddingVertical: space(2.5),
    paddingHorizontal: space(3),
  },
  error: { ...type.sub, color: colors.danger, lineHeight: 19 },
});
