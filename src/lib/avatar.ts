import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import { supabase } from "@/lib/supabase";

export const AVATAR_BUCKET = "avatars";
const SIZE = 512;
const QUALITY = 0.8;

/**
 * Turns a picked photo into what we upload: a centred square, 512 x 512,
 * JPEG at 0.8. A phone photo of several MB becomes roughly 50 KB, and every
 * avatar has the same shape whatever the picker's crop did.
 */
export async function prepareAvatar(uri: string): Promise<string> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const side = Math.min(original.width, original.height);
  const square = await ImageManipulator.manipulate(original)
    .crop({
      originX: Math.floor((original.width - side) / 2),
      originY: Math.floor((original.height - side) / 2),
      width: side,
      height: side,
    })
    .resize({ width: SIZE, height: SIZE })
    .renderAsync();
  const saved = await square.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY });
  return saved.uri;
}

/**
 * Where a new avatar goes: `<user id>/<random>.jpg`. A new name every time
 * means files are never overwritten, so no cache ever shows an old photo,
 * and it matches the profiles_avatar_path_owner check in the database.
 */
export function newAvatarPath(userId: string, randomId: string): string {
  return `${userId}/${randomId}.jpg`;
}

/** The bucket is public, so the URL needs no token and works in <Image>. */
export function avatarUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}
