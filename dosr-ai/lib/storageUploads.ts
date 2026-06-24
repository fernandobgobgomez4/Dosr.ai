// Image upload helper for Supabase Storage.
// -----------------------------------------------------------------------------
// The `user-images` bucket is PRIVATE — objects are not publicly readable.
//
// Object paths are namespaced per user:  {uid}/{folder}/{timestamp}_{rand}.jpg
// The leading `{uid}/` segment is LOAD-BEARING: the Storage RLS policy allows a
// write only when the first path segment equals the caller's auth.uid(). Omit it
// and the upload is rejected. Never build a path without the uid prefix.
//
// Contract with the rest of the app:
//   • uploadImage() returns the storage PATH (a string like
//     "<uid>/avatars/1718900000000.jpg"), NOT a URL. Store THAT path in the DB
//     column (avatar_url / dm_messages.image / social_posts.images / etc.).
//   • Because the bucket is private, display sites must mint a short-lived signed
//     URL at render time via getSignedImageUrl(path). Signed URLs expire (1h
//     here) and must not be persisted.
//
// Both functions fail soft: they log and return null rather than throwing, so a
// failed upload or a signed-URL miss degrades gracefully instead of crashing the
// caller. Callers should treat null as "no remote image" and fall back.
//
// API notes (verified against installed versions):
//   • expo-image-manipulator@14.0.8 — uses manipulateAsync (present, not
//     deprecated in this version).
//   • expo-file-system@19 — uses the File class; new File(uri).bytes() returns a
//     Uint8Array, which supabase-js accepts directly as the upload body.
import { supabase } from './supabase';
import * as ImageManipulator from 'expo-image-manipulator';
import { File } from 'expo-file-system';

const BUCKET = 'user-images';

// Downscale to <=1200px wide (aspect preserved) and re-encode as JPEG q~0.7 to
// keep upload payloads and Storage usage modest. Returns the local URI of the
// processed copy.
async function compressForUpload(localUri: string): Promise<string> {
  const result = await ImageManipulator.manipulateAsync(
    localUri,
    [{ resize: { width: 1200 } }],
    { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG },
  );
  return result.uri;
}

/**
 * Upload a local image to the private `user-images` bucket.
 *
 * @param localUri  a local file:// URI from the image picker / document dir
 * @param folder    logical sub-folder, e.g. 'avatars' | 'dm' | 'posts' | 'progress'
 * @returns the storage PATH ("{uid}/{folder}/{ts}.jpg") to persist in the DB,
 *          or null if there's no signed-in user or the upload fails.
 */
export async function uploadImage(
  localUri: string,
  folder: string,
): Promise<string | null> {
  try {
    // Require an authenticated user — the uid is both the RLS key and the path
    // prefix. No user → nothing to upload against; bail gracefully.
    const { data: auth, error: authError } = await supabase.auth.getUser();
    const userId = auth?.user?.id;
    if (authError || !userId) {
      console.warn('[storageUploads] upload skipped: no authenticated user');
      return null;
    }

    const compressedUri = await compressForUpload(localUri);

    // expo-file-system@19 File API: bytes() yields a Uint8Array, which
    // supabase-js uploads as a binary body (more reliable in RN than a Blob).
    const bytes = await new File(compressedUri).bytes();

    // uid-prefixed path — required for the Storage RLS write policy. The leaf is
    // timestamp + a short random suffix so two uploads in the same millisecond
    // (e.g. a multi-image post) can't collide on the same object name. The
    // <uid>/<folder>/ structure is unchanged — only the file leaf gains entropy.
    const rand = Math.random().toString(36).slice(2, 8);
    const path = `${userId}/${folder}/${Date.now()}_${rand}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });

    if (uploadError) {
      console.warn('[storageUploads] upload failed:', uploadError.message);
      return null;
    }

    return path;
  } catch (e) {
    console.warn(
      '[storageUploads] upload threw:',
      e instanceof Error ? e.message : e,
    );
    return null;
  }
}

/**
 * Mint a short-lived signed URL for a stored object path. The bucket is private,
 * so this is how display sites turn a persisted path into something <Image> can
 * load. The URL expires after 1 hour — fetch it at render time, never store it.
 *
 * @param path  the storage path previously returned by uploadImage()
 * @returns a signed URL string, or null on error.
 */
export async function getSignedImageUrl(path: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) {
      if (error) console.warn('[storageUploads] signed URL failed:', error.message);
      return null;
    }
    return data.signedUrl;
  } catch (e) {
    console.warn(
      '[storageUploads] signed URL threw:',
      e instanceof Error ? e.message : e,
    );
    return null;
  }
}
