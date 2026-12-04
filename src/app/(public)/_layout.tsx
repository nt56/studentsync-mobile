import { useThemeColors } from "@/lib/colors";
import { Stack } from "expo-router";
import { useReducedMotion } from "react-native-reanimated";

export default function PublicLayout() {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: reduceMotion ? "none" : "slide_from_right",
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
