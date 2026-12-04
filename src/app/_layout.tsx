import { useAuthListener } from "@/hooks/use-auth";
import { GATE_HOME, useGate, type Gate } from "@/hooks/use-gate";
import { useThemeColors } from "@/lib/colors";
import { initSentry } from "@/lib/sentry";
import { AppThemeProvider } from "@/providers/theme-provider";
import { store } from "@/store";
import * as Sentry from "@sentry/react-native";
import { Stack, useRootNavigationState, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef } from "react";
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

      {/* Signed in through Google or GitHub, without phone, gender or birth date. */}
      <Stack.Protected guard={gate === "incomplete"}>
        <Stack.Screen name="complete-profile" />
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
          name="settings/profile"
          options={{ ...header, title: "Edit profile" }}
        />
        <Stack.Screen
          name="settings/password"
          options={{ ...header, title: "Change password" }}
        />
      </Stack.Protected>

      {/* GitHub's browser returns here; reachable in every state on purpose. */}
      <Stack.Screen name="auth/callback" options={{ animation: "none" }} />
    </Stack>
  );
}
