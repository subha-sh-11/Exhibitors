import { Ionicons } from "@expo/vector-icons";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "./src/auth";
import { ErrorBoundary } from "./src/components/ErrorBoundary";
import { ErrorState, Loading } from "./src/components/ui";
import { LangProvider, useT } from "./src/i18n";
import type { RootStackParamList, TabParamList } from "./src/navigation";
import AddShowScreen from "./src/screens/AddShowScreen";
import CanteenItemScreen from "./src/screens/CanteenItemScreen";
import CanteenPurchaseScreen from "./src/screens/CanteenPurchaseScreen";
import CanteenScreen from "./src/screens/CanteenScreen";
import CashBookScreen from "./src/screens/CashBookScreen";
import DaySummaryScreen from "./src/screens/DaySummaryScreen";
import HelpScreen from "./src/screens/HelpScreen";
import HistoryScreen from "./src/screens/HistoryScreen";
import LoginScreen from "./src/screens/LoginScreen";
import MoneyOutScreen from "./src/screens/MoneyOutScreen";
import ProfileScreen from "./src/screens/ProfileScreen";
import PickMovieScreen from "./src/screens/PickMovieScreen";
import ReportScreen from "./src/screens/ReportScreen";
import ScreenShowsScreen from "./src/screens/ScreenShowsScreen";
import ShowEntryScreen from "./src/screens/ShowEntryScreen";
import TheatreScreen from "./src/screens/TheatreScreen";
import TodayScreen from "./src/screens/TodayScreen";
import { colors, font } from "./src/theme";
import { useAppUpdates } from "./src/useAppUpdates";

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.bg,
    primary: colors.accent,
    card: colors.surface,
    text: colors.ink,
    border: colors.separator,
  },
  fonts: {
    regular: { fontFamily: font, fontWeight: "400" as const },
    medium: { fontFamily: font, fontWeight: "500" as const },
    bold: { fontFamily: font, fontWeight: "600" as const },
    heavy: { fontFamily: font, fontWeight: "700" as const },
  },
};

const headerStyle = {
  headerTintColor: colors.accentText,
  headerTitleStyle: { color: colors.ink, fontFamily: font, fontSize: 16, fontWeight: "700" as const },
  headerShadowVisible: true,
  headerStyle: { backgroundColor: colors.surface },
};

type IconName = keyof typeof Ionicons.glyphMap;
const TAB_ICONS: Record<keyof TabParamList, [IconName, IconName]> = {
  TodayTab: ["ticket-outline", "ticket"],
  ReportTab: ["reader-outline", "reader"],
  HistoryTab: ["time-outline", "time"],
  ProfileTab: ["person-circle-outline", "person-circle"],
};

const tabPill = { width: 60, height: 32, borderRadius: 16, alignItems: "center" as const, justifyContent: "center" as const };
const tabPillOn = { backgroundColor: "#FFFFFF" };

function Tabs() {
  const t = useT();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        // Each tab draws its own header (date + large title + avatar).
        headerShown: false,
        // A solid blue bar: the tab you're on sits in a white pill, so it's plain where you are.
        tabBarActiveTintColor: "#FFFFFF",
        tabBarInactiveTintColor: "rgba(255,255,255,0.78)",
        tabBarLabelStyle: { fontFamily: font, fontSize: 12, fontWeight: "700", marginTop: 2, marginBottom: Platform.OS === "web" ? 8 : 0 },
        tabBarIconStyle: { width: 60, height: 32 },
        tabBarStyle: {
          backgroundColor: colors.accent,
          borderTopWidth: 0,
          paddingTop: 8,
          boxShadow: "0px -4px 16px rgba(26,34,48,0.18)",
          // Phones size the bar around the home indicator; the web preview needs room for labels.
          ...(Platform.OS === "web" ? { height: 76 } : {}),
        },
        tabBarBadgeStyle: { backgroundColor: colors.danger, borderWidth: 2, borderColor: colors.accent, fontWeight: "700", marginLeft: 14, marginTop: -6 },
        tabBarIcon: ({ focused }) => (
          <View style={[tabPill, focused && tabPillOn]}>
            <Ionicons name={TAB_ICONS[route.name][focused ? 1 : 0]} size={22} color={focused ? colors.accent : "rgba(255,255,255,0.85)"} />
          </View>
        ),
      })}
    >
      <Tab.Screen name="TodayTab" component={TodayScreen} options={{ title: t("Today") }} />
      <Tab.Screen name="ReportTab" component={ReportScreen} options={{ title: t("Report") }} />
      <Tab.Screen name="HistoryTab" component={HistoryScreen} options={{ title: t("History") }} />
      <Tab.Screen name="ProfileTab" component={ProfileScreen} options={{ title: t("Profile") }} />
    </Tab.Navigator>
  );
}

function Routes() {
  const t = useT();
  const { me, restoring, restoreError, restore } = useAuth();
  if (restoring) return <Loading />;
  // Couldn't check the saved sign-in, such as with no signal: keep it, and try again on request.
  if (restoreError) return <ErrorState message={restoreError} onRetry={() => void restore()} />;

  return (
    <Stack.Navigator screenOptions={{ ...headerStyle, headerBackButtonDisplayMode: "minimal" }}>
      {!me ? (
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      ) : (
        <>
          <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
          <Stack.Screen name="Theatre" component={TheatreScreen} options={{ title: "" }} />
          <Stack.Screen name="ScreenShows" component={ScreenShowsScreen} options={{ title: "" }} />
          <Stack.Screen name="PickMovie" component={PickMovieScreen} options={{ title: "" }} />
          <Stack.Screen name="ShowEntry" component={ShowEntryScreen} options={{ title: "" }} />
          <Stack.Screen name="Help" component={HelpScreen} options={{ title: t("Help") }} />
          <Stack.Screen name="AddShow" component={AddShowScreen} options={{ title: t("Add an extra show") }} />
          <Stack.Screen name="DaySummary" component={DaySummaryScreen} options={{ title: t("Day summary") }} />
          <Stack.Screen name="CashBook" component={CashBookScreen} options={{ title: t("Cash book") }} />
          <Stack.Screen name="MoneyOut" component={MoneyOutScreen} options={{ title: t("Add money out") }} />
          <Stack.Screen name="Canteen" component={CanteenScreen} options={{ title: t("Canteen") }} />
          <Stack.Screen name="CanteenPurchase" component={CanteenPurchaseScreen} options={{ title: t("Add a purchase") }} />
          <Stack.Screen name="CanteenItem" component={CanteenItemScreen} options={{ title: t("Add an item") }} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  useAppUpdates();
  const [fontsLoaded, fontError] = useFonts([
    {
      fontFamily: font,
      fontDefinitions: [
        { path: Inter_400Regular, weight: 400 },
        { path: Inter_500Medium, weight: 500 },
        { path: Inter_600SemiBold, weight: 600 },
        { path: Inter_700Bold, weight: 700 },
      ],
    },
  ]);
  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <LangProvider>
          <AuthProvider>
            <NavigationContainer theme={navTheme}>
              <View style={{ flex: 1, backgroundColor: colors.bg }}>
                <Routes />
              </View>
            </NavigationContainer>
          </AuthProvider>
        </LangProvider>
      </ErrorBoundary>
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}
