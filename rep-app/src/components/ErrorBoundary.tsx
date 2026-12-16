import * as Updates from "expo-updates";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, space } from "../theme";
import { Button } from "./ui";

/**
 * When a screen fails while drawing, an installed app would simply close. This shows what
 * happened and a button to start the app again instead. The rep stays signed in.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[app] A screen failed:", error, info.componentStack);
  }

  private startAgain = () => {
    // In an installed app, a full restart; in development and on the web, draw it again.
    if (!__DEV__ && Updates.isEnabled) void Updates.reloadAsync().catch(() => this.setState({ failed: false }));
    else this.setState({ failed: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={styles.wrap}>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.body}>
          The app hit a problem on this screen. Shows you&apos;ve already saved are safe. Start again to carry on.
        </Text>
        <View style={{ marginTop: space(5), alignSelf: "stretch" }}>
          <Button title="Start again" onPress={this.startAgain} />
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: space(8), backgroundColor: colors.bg },
  title: { fontSize: 18, fontWeight: "700", color: colors.ink, textAlign: "center" },
  body: { marginTop: space(2), fontSize: 15, lineHeight: 21, color: colors.muted, textAlign: "center" },
});
