import { useAuthListener, useMe } from "@/hooks/use-auth";
import { useThemeColors } from "@/lib/colors";
import { initSentry } from "@/lib/sentry";
import { AppThemeProvider } from "@/providers/theme-provider";
import { store } from "@/store";
import { useAppSelector } from "@/store/hooks";
import * as Sentry from "@sentry/react-native";
import { Stack, useRootNavigationState, useRouter, type Href } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Provider } from "react-redux";
import "./global.css";

// Where the stack lands when guards flip (for example after sign-out): the
// welcome screen, not whichever auth screen sorts first.
export const unstable_settings = { initialRouteName: "(public)" };

initSentry();
void SplashScreen.preventAutoHideAsync();

// Longest we keep the splash screen while the profile loads.
const PROFILE_TIMEOUT_MS = 15_000;

function RootLayout() {
  return (
    <Provider store={store}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <AppThemeProvider>
            <RootNavigator />
          </AppThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </Provider>
  );
}

export default Sentry.wrap(RootLayout);

type Gate = "loading" | "signedOut" | "problem" | "student" | "organizer" | "admin";

function useGate(): Gate {
  const { status, recovering } = useAppSelector((s) => s.auth);
  const { data: me, isError, isLoading, isUninitialized } = useMe();
  const [timedOut, setTimedOut] = useState(false);

  const waiting = status === "signedIn" && !recovering && (isLoading || isUninitialized);
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setTimedOut(true), PROFILE_TIMEOUT_MS);
    return () => {
      clearTimeout(t);
      setTimedOut(false);
    };
  }, [waiting]);

  if (status === "loading") return "loading";
  if (status === "signedOut" || recovering) return "signedOut";
  if (waiting) return timedOut ? "problem" : "loading";
  if (isError || !me || me.deleted) return "problem";
  return me.role;
}

const GATE_HOME: Record<Exclude<Gate, "loading">, Href> = {
  signedOut: "/",
  problem: "/account-problem",
  student: "/home",
  organizer: "/organize/dashboard",
  admin: "/admin/dashboard",
};

/**
 * Stack.Protected hides the old groups when a guard flips, but the router does
 * not always land on the new one (it can show "not found"). So when the gate
 * changes while the app is running, go to the new home explicitly. On cold
 * start the router already resolves the right screen, so that is left alone.
 */
function useGateRedirect(gate: Gate) {
  const router = useRouter();
  const ready = !!useRootNavigationState()?.key;
  const previous = useRef<Gate>("loading");
  useEffect(() => {
    if (!ready || gate === "loading") return;
    if (previous.current !== "loading" && previous.current !== gate) {
      router.replace(GATE_HOME[gate]);
    }
    previous.current = gate;
  }, [gate, ready, router]);
}

function RootNavigator() {
  useAuthListener();
  const gate = useGate();
  useGateRedirect(gate);
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (gate !== "loading") void SplashScreen.hideAsync();
  }, [gate]);

  const header = {
    headerShown: true,
    headerStyle: { backgroundColor: colors.card },
    headerTintColor: colors.foreground,
    headerShadowVisible: false,
  } as const;

  const signedInRole = gate === "student" || gate === "organizer" || gate === "admin";

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: reduceMotion ? "none" : "slide_from_right",
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={gate === "signedOut"}>
        <Stack.Screen name="(public)" />
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={gate === "problem"}>
        <Stack.Screen name="account-problem" />
      </Stack.Protected>

      <Stack.Protected guard={gate === "student"}>
        <Stack.Screen name="(student)" />
      </Stack.Protected>
      <Stack.Protected guard={gate === "organizer"}>
        <Stack.Screen name="organize/(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={gate === "admin"}>
        <Stack.Screen name="admin/(tabs)" />
      </Stack.Protected>

      <Stack.Protected guard={signedInRole}>
        <Stack.Screen
          name="settings/password"
          options={{ ...header, title: "Change password" }}
        />
      </Stack.Protected>
    </Stack>
  );
}
