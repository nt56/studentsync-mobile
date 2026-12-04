import { Avatar } from "@/components/ui/misc";
import { avatarUrl, prepareAvatar } from "@/lib/avatar";
import { useThemeColors } from "@/lib/colors";
import type { AppError } from "@/lib/errors";
import {
  useRemoveAvatarMutation,
  useSetAvatarMutation,
  type Me,
} from "@/store/api/profile-api";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";

const SIZE = 104;

/**
 * Tap the photo for "Choose photo" / "Remove photo". A picked photo shows at
 * once; if the upload fails, the old one comes back with the reason.
 */
export function AvatarPicker({ me }: { me: Me }) {
  const colors = useThemeColors();
  const [setAvatar, { isLoading: uploading }] = useSetAvatarMutation();
  const [removeAvatar, { isLoading: removing }] = useRemoveAvatarMutation();
  // The picked photo, and the avatar it replaces. It shows only while the
  // saved profile still points at that old avatar, so no old photo flashes
  // between the upload and the profile refresh.
  const [preview, setPreview] = useState<{ uri: string; replaces: string | null } | null>(null);
  const [error, setError] = useState("");
  const busy = uploading || removing;
  const name = `${me.firstName} ${me.lastName}`.trim();
  const shown = preview && preview.replaces === me.avatarPath ? preview.uri : null;

  async function choose() {
    setError("");
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError("Allow photo access in Settings to choose a profile photo.");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    // Backing out of the picker is not an error.
    if (picked.canceled || !picked.assets[0]) return;

    setPreview({ uri: picked.assets[0].uri, replaces: me.avatarPath });
    try {
      const uri = await prepareAvatar(picked.assets[0].uri);
      await setAvatar({ userId: me.id, uri, previousPath: me.avatarPath }).unwrap();
    } catch (err) {
      setPreview(null);
      setError(
        (err as Partial<AppError>).code
          ? (err as AppError).message
          : "Couldn't use that photo. Try another one.",
      );
    }
  }

  function remove() {
    Alert.alert("Remove photo?", "Your initials will show instead.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          setError("");
          try {
            await removeAvatar({ userId: me.id, previousPath: me.avatarPath }).unwrap();
          } catch (err) {
            setError((err as AppError).message);
          }
        },
      },
    ]);
  }

  function openMenu() {
    if (!me.avatarPath) return void choose();
    Alert.alert("Profile photo", undefined, [
      { text: "Choose photo", onPress: () => void choose() },
      { text: "Remove photo", style: "destructive", onPress: remove },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  return (
    <View className="items-center gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Change profile photo"
        accessibilityState={{ busy }}
        disabled={busy}
        onPress={openMenu}
        className="active:opacity-80"
      >
        <Avatar uri={shown ?? avatarUrl(me.avatarPath)} name={name} size={SIZE} />
        <View className="absolute bottom-0 right-0 h-9 w-9 items-center justify-center rounded-full border-2 border-card bg-primary">
          {busy ? (
            <ActivityIndicator size="small" color={colors.primaryForeground} />
          ) : (
            <MaterialCommunityIcons name="camera" size={18} color={colors.primaryForeground} />
          )}
        </View>
      </Pressable>
      {error ? (
        <Text className="text-center text-xs text-destructive" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
