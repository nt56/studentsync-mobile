import { AnimatedTabBar } from "@/components/ui/animated-tab-bar";
import { useThemeColors } from "@/lib/colors";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Tabs } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useReducedMotion } from "react-native-reanimated";

type Icon = keyof typeof MaterialCommunityIcons.glyphMap;
export interface TabSpec {
  name: string;
  title: string;
  icon: Icon;
  /** Outline version shown when the tab isn't selected. */
  iconOutline: Icon;
}

/** The tab bar all three roles share. Each role passes its own tabs. */
export function RoleTabs({ tabs }: { tabs: TabSpec[] }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <Tabs
        tabBar={(props) => <AnimatedTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: reduceMotion ? "none" : "fade",
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        {tabs.map((t) => (
          <Tabs.Screen
            key={t.name}
            name={t.name}
            options={{
              title: t.title,
              tabBarIcon: ({ color, size, focused }) => (
                <MaterialCommunityIcons
                  name={focused ? t.icon : t.iconOutline}
                  color={color as string}
                  size={size}
                />
              ),
            }}
          />
        ))}
      </Tabs>
    </SafeAreaView>
  );
}
