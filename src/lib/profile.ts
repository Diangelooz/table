import type { ProfileLink } from "../store";
import { supabase } from "./supabase";

export interface ProfileRow {
  id: string;
  handle: string | null;
  display_name: string | null;
  bio: string | null;
  pronouns: string | null;
  links: ProfileLink[] | null;
  avatar_url: string | null;
  avatar_kind: "image" | "video" | "gif" | null;
  banner_color: string | null;
  banner_url: string | null;
  likes_public: boolean | null;
  followers: number | null;
  following_count: number | null;
  display_name_updated_at: string | null;
  username_updated_at: string | null;
}

export interface ProfileResult {
  row: ProfileRow | null;
  error: string | null;
}

const PROFILE_BASE_COLUMNS = [
  "id",
  "handle",
  "display_name",
  "bio",
  "pronouns",
  "links",
  "avatar_url",
  "avatar_kind",
  "banner_color",
  "banner_url",
  "likes_public",
  "followers",
  "display_name_updated_at",
  "username_updated_at",
].join(", ");

/** The public view adds counts derived from the follows table. */
const PROFILE_COLUMNS = `${PROFILE_BASE_COLUMNS}, following_count`;

/** Columns an authenticated user is allowed to write. Mirrors the RLS grants. */
const WRITABLE_COLUMNS = new Set([
  "handle",
  "display_name",
  "bio",
  "pronouns",
  "links",
  "avatar_url",
  "avatar_kind",
  "banner_color",
  "banner_url",
  "likes_public",
]);

export async function fetchProfile(userId: string): Promise<ProfileResult> {
  if (!supabase) return { row: null, error: null };

  // The view derives follower counts from the follows table, so they stay
  // correct even though the profiles column itself is server-managed.
  const { data, error } = await supabase
    .from("profiles_public")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  if (!error) return { row: (data as unknown as ProfileRow | null) ?? null, error: null };

  const fallback = await supabase
    .from("profiles")
    .select(PROFILE_BASE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  if (fallback.error) return { row: null, error: error.message };
  return { row: (fallback.data as unknown as ProfileRow | null) ?? null, error: null };
}

/**
 * Saves the signed-in user's profile and returns the row the database ended up
 * with, including server-managed timestamps. Upsert rather than update so a
 * user whose trigger row never landed can still create it.
 */
export async function saveProfileRow(
  userId: string,
  patch: Record<string, unknown>
): Promise<ProfileResult> {
  if (!supabase) return { row: null, error: null };

  const payload: Record<string, unknown> = { id: userId };
  for (const [key, value] of Object.entries(patch)) {
    if (WRITABLE_COLUMNS.has(key)) payload[key] = value;
  }

  // Update first: the migration grants column-level UPDATE only, and an upsert's
  // ON CONFLICT DO UPDATE needs table-level UPDATE, which is deliberately not
  // granted. A brand-new user with no trigger row falls back to an insert.
  const changes = { ...payload };
  delete changes.id;

  const updated = await supabase
    .from("profiles")
    .update(changes)
    .eq("id", userId)
    .select(PROFILE_BASE_COLUMNS)
    .maybeSingle();

  if (updated.error) return { row: null, error: updated.error.message };

  let data: unknown = updated.data;
  if (!data) {
    const inserted = await supabase
      .from("profiles")
      .insert(payload)
      .select(PROFILE_BASE_COLUMNS)
      .single();
    if (inserted.error) return { row: null, error: inserted.error.message };
    data = inserted.data;
  }

  // Re-read through the view so computed follower counts come back with it.
  const refreshed = await fetchProfile(userId);
  if (refreshed.row) return refreshed;

  // PostgREST's return type is not inferred without generated DB types.
  return { row: (data as unknown as ProfileRow | null) ?? null, error: null };
}
