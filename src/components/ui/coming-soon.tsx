import { useThemeColors } from "@/lib/colors";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Text, View } from "react-native";

/** Placeholder for a screen that a later phase builds. */
export function ComingSoon({
  icon,
  title,
  phase,
  description,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  phase: number;
  description: string;
}) {
  const colors = useThemeColors();
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background p-8">
      <MaterialCommunityIcons name={icon} size={56} color={colors.mutedForeground} />
      <Text className="text-center text-xl font-semibold text-foreground">{title}</Text>
      <Text className="text-center text-sm font-medium text-primary">
        Arrives in Phase {phase}
      </Text>
      <Text className="text-center text-sm text-muted-foreground">{description}</Text>
    </View>
  );
}
