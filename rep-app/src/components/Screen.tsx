import type { ReactNode } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { colors, space } from "../theme";

/** Scrollable grouped-background screen with optional header and pull-to-refresh. */
export function Screen({
  children,
  header,
  refreshing,
  onRefresh,
}: {
  children: ReactNode;
  header?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingBottom: space(10), flexGrow: 1 }}
      refreshControl={
        onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.muted} /> : undefined
      }
    >
      {header}
      {children}
    </ScrollView>
  );
}

/** Keeps the header visible while a tab is loading, empty or failed. */
export function HeaderOnly({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      {children}
    </View>
  );
}
