// SignedImage — a drop-in <Image> (expo-image) for photos whose `path` may be
// EITHER a local URI (file://…) OR a bare Supabase Storage path.
//
//   • Local URI (contains '://') → rendered directly, no network round-trip.
//   • Bare Storage path (no '://') → resolved to a short-lived SIGNED URL at
//     render time via getSignedImageUrl (the bucket is private).
//
// The signed URL is 1-hour and lives ONLY in this component's transient state —
// it is never persisted and re-mints on remount or when `path` changes. The
// '://' test mirrors the sync layer (lib/progressSync) so the two stay consistent.
import React, { useEffect, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Image, type ImageProps } from 'expo-image';
import { getSignedImageUrl } from '../lib/storageUploads';

// Drop-in: every <Image> prop passes through except `source`, which we derive
// from `path`. `style` is pulled out so the loading placeholder can reuse it.
type SignedImageProps = Omit<ImageProps, 'source'> & { path: string };

export function SignedImage({ path, style, ...rest }: SignedImageProps) {
  const isLocal = path.includes('://');
  const [signedUrl, setSignedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (path.includes('://')) return; // local URI — nothing to sign
    let active = true;
    setSignedUrl(null); // clear while (re)resolving so a stale URL never shows
    getSignedImageUrl(path).then((url) => {
      if (active) setSignedUrl(url);
    });
    return () => {
      active = false; // unmount / path-change guard
    };
  }, [path]);

  if (isLocal) {
    return <Image source={{ uri: path }} style={style} {...rest} />;
  }
  if (!signedUrl) {
    // Not yet resolved (or signing failed) — keep layout from jumping.
    return <View style={style as StyleProp<ViewStyle>} />;
  }
  return <Image source={{ uri: signedUrl }} style={style} {...rest} />;
}
