import { motion } from "@/lib/motion";
import type { ReactNode } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";

/** The card layout shared by every signed-out form. */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    // `behavior="height"` is what resizes the screen above the keyboard on Android.
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-background"
    >
      <ScrollView
        contentContainerClassName="flex-grow justify-center p-4 md:p-6"
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View
          entering={motion.up}
          className="mx-auto w-full max-w-md rounded-3xl border border-border/50 bg-card p-6 shadow-lg sm:p-8"
        >
          <View className="mb-6 items-center justify-center">
            <Image
              source={require("../../../assets/images/StudentSync_icon.png")}
              style={{ width: 80, height: 80 }}
              resizeMode="contain"
            />
          </View>
          <Text className="text-center text-3xl font-bold text-foreground">
            {title}
          </Text>
          {subtitle ? (
            <Text className="mb-6 mt-2 text-center text-base text-muted-foreground">
              {subtitle}
            </Text>
          ) : null}
          <View className="gap-5">{children}</View>
          {footer ? <View className="mt-8 items-center gap-2">{footer}</View> : null}
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <View className="rounded-lg bg-destructive/10 p-3" accessibilityRole="alert">
      <Text className="text-center text-sm font-medium text-destructive">
        {message}
      </Text>
    </View>
  );
}

export function FormNotice({ message }: { message: string }) {
  if (!message) return null;
  return (
    <View className="rounded-lg bg-accent p-3">
      <Text className="text-center text-sm font-medium text-accent-foreground">
        {message}
      </Text>
    </View>
  );
}
