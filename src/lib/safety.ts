import { supabase } from "./supabase";

/** Blocks, mutes, keyword mutes and the report review queue. */

export interface SafetyUser {
  id: string;
  handle: string;
  name: string;
  color: string;
  avatarUrl: string | null;
}

export type ReportStatus = "open" | "hidden" | "kept";

export interface ReportRow {
  id: string;
  reporterId: string;
  reporterHandle: string;
  reporterName: string;
  targetKind: string;
  targetRef: string | null;
  reason: string;
  details: string;
  status: ReportStatus;
  note: string;
  createdAt: string;
  postCaption: string | null;
  postPoster: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Names the migration when the safety tables are missing. */
function safetyError(message: string): string {
  if (
    /does not exist|schema cache|Could not find the table|column .* does not exist|Could not find the .*column/i.test(
      message
    )
  ) {
    return "Run the 0006_followups migration, then reload.";
  }
  return message;
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function isPostId(value: string | null | undefined): boolean {
  return Boolean(value && UUID.test(value));
}

/** Real accounts have a UUID. Seeded demo cooks do not. */
export function isUserId(value: string | null | undefined): boolean {
  return isPostId(value);
}

const NO_CLIENT = "Supabase is not configured.";

/** The ids and words this account has hidden. */
export async function fetchSafetyIds(
  userId: string
): Promise<{ blocked: string[]; muted: string[]; words: string[]; error?: string }> {
  if (!supabase) return { blocked: [], muted: [], words: [], error: NO_CLIENT };

  const [blocks, mutes, words] = await Promise.all([
    supabase.from("blocks").select("blocked_id").eq("blocker_id", userId),
    supabase.from("mutes").select("muted_id").eq("muter_id", userId),
    supabase.from("keyword_mutes").select("word").eq("user_id", userId),
  ]);

  const error = blocks.error ?? mutes.error ?? words.error;
  if (error) {
    return { blocked: [], muted: [], words: [], error: safetyError(error.message) };
  }

  return {
    blocked: ((blocks.data ?? []) as { blocked_id: string }[]).map((row) => row.blocked_id),
    muted: ((mutes.data ?? []) as { muted_id: string }[]).map((row) => row.muted_id),
    words: ((words.data ?? []) as { word: string }[]).map((row) => row.word),
  };
}

/** A map in the shape the feed filter already uses. */
export async function loadBlockedMap(
  userId: string
): Promise<{ blocked: Record<string, boolean>; error?: string }> {
  if (!supabase) return { blocked: {}, error: NO_CLIENT };

  const { data, error } = await supabase
    .from("blocks")
    .select("blocked_id")
    .eq("blocker_id", userId);

  if (error) return { blocked: {}, error: safetyError(error.message) };

  const blocked: Record<string, boolean> = {};
  for (const row of (data ?? []) as { blocked_id: string }[]) blocked[row.blocked_id] = true;
  return { blocked };
}

/** The muted accounts, in the same shape as loadBlockedMap. */
export async function loadMuteMap(
  userId: string
): Promise<{ muted: Record<string, boolean>; error?: string }> {
  if (!supabase) return { muted: {}, error: NO_CLIENT };

  const { data, error } = await supabase
    .from("mutes")
    .select("muted_id")
    .eq("muter_id", userId);

  if (error) return { muted: {}, error: safetyError(error.message) };

  const muted: Record<string, boolean> = {};
  for (const row of (data ?? []) as { muted_id: string }[]) muted[row.muted_id] = true;
  return { muted };
}

export async function blockUser(
  blockerId: string,
  blockedId: string
): Promise<{ error?: string }> {
  if (!supabase) return { error: NO_CLIENT };
  if (blockerId === blockedId) return {};

  const { error } = await supabase
    .from("blocks")
    .insert({ blocker_id: blockerId, blocked_id: blockedId });

  if (error && error.code !== "23505") return { error: safetyError(error.message) };
  return {};
}

export async function unblockUser(
  blockerId: string,
  blockedId: string
): Promise<{ error?: string }> {
  if (!supabase) return { error: NO_CLIENT };

  const { error } = await supabase
    .from("blocks")
    .delete()
    .eq("blocker_id", blockerId)
    .eq("blocked_id", blockedId);

  return error ? { error: safetyError(error.message) } : {};
}

export async function muteUser(
  muterId: string,
  mutedId: string
): Promise<{ error?: string }> {
  if (!supabase) return { error: NO_CLIENT };
  if (muterId === mutedId) return {};

  const { error } = await supabase
    .from("mutes")
    .insert({ muter_id: muterId, muted_id: mutedId });

  if (error && error.code !== "23505") return { error: safetyError(error.message) };
  return {};
}

export async function unmuteUser(
  muterId: string,
  mutedId: string
): Promise<{ error?: string }> {
  if (!supabase) return { error: NO_CLIENT };

  const { error } = await supabase
    .from("mutes")
    .delete()
    .eq("muter_id", muterId)
    .eq("muted_id", mutedId);

  return error ? { error: safetyError(error.message) } : {};
}

export async function addKeywordMute(
  userId: string,
  word: string
): Promise<{ error?: string }> {
  if (!supabase) return { error: NO_CLIENT };

  const clean = word.trim().toLowerCase().slice(0, 60);
  if (clean.length < 2) return { error: "Use at least 2 letters." };

  const { error } = await supabase
    .from("keyword_mutes")
    .insert({ user_id: userId, word: clean });

  if (error && error.code !== "23505") return { error: safetyError(error.message) };
  return {};
}

export async function removeKeywordMute(
  userId: string,
  word: string
): Promise<{ error?: string }> {
  if (!supabase) return { error: NO_CLIENT };

  const { error } = await supabase
    .from("keyword_mutes")
    .delete()
    .eq("user_id", userId)
    .eq("word", word);

  return error ? { error: safetyError(error.message) } : {};
}

async function peopleFromIds(
  ids: string[]
): Promise<{ users: SafetyUser[]; error?: string }> {
  if (!supabase || ids.length === 0) return { users: [] };

  const { data, error } = await supabase
    .from("profiles_public")
    .select("id, handle, display_name, banner_color, avatar_url")
    .in("id", ids.slice(0, 100));

  if (error) return { users: [], error: safetyError(error.message) };

  return {
    users: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: str(row.id),
      handle: str(row.handle, "cook"),
      name: str(row.display_name, str(row.handle, "Cook")),
      color: str(row.banner_color, "#ff7a1a"),
      avatarUrl: (row.avatar_url as string | null) ?? null,
    })),
  };
}

export async function fetchBlockedUsers(
  userId: string
): Promise<{ users: SafetyUser[]; error?: string }> {
  if (!supabase) return { users: [], error: NO_CLIENT };

  const { data, error } = await supabase
    .from("blocks")
    .select("blocked_id")
    .eq("blocker_id", userId);

  if (error) return { users: [], error: safetyError(error.message) };

  const ids = ((data ?? []) as { blocked_id: string }[]).map((row) => row.blocked_id);
  return peopleFromIds(ids);
}

export async function fetchMutedUsers(
  userId: string
): Promise<{ users: SafetyUser[]; error?: string }> {
  if (!supabase) return { users: [], error: NO_CLIENT };

  const { data, error } = await supabase
    .from("mutes")
    .select("muted_id")
    .eq("muter_id", userId);

  if (error) return { users: [], error: safetyError(error.message) };

  const ids = ((data ?? []) as { muted_id: string }[]).map((row) => row.muted_id);
  return peopleFromIds(ids);
}

export async function isAdmin(userId: string): Promise<boolean> {
  if (!supabase) return false;

  const { data, error } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", userId)
    .maybeSingle();

  if (error) return false;
  return (data as { is_admin?: boolean } | null)?.is_admin === true;
}

/** A report from inside the app. The reason list comes from the caller. */
export async function reportPost(
  reporterId: string,
  postId: string,
  reason: string,
  details = ""
): Promise<{ error?: string }> {
  if (!supabase) return { error: NO_CLIENT };

  const { error } = await supabase.from("reports").insert({
    reporter_id: reporterId,
    target_kind: "video",
    target_ref: postId,
    reason,
    details: details.trim() || null,
  });

  return error ? { error: safetyError(error.message) } : {};
}

type ReportRaw = Record<string, unknown>;

/** Open reports first. Each row carries the reported post when it is a post. */
export async function fetchReports(): Promise<{ reports: ReportRow[]; error?: string }> {
  if (!supabase) return { reports: [], error: NO_CLIENT };

  const { data, error } = await supabase
    .from("reports")
    .select("id, reporter_id, target_kind, target_ref, reason, details, status, note, created_at")
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return { reports: [], error: safetyError(error.message) };

  const rows = (data ?? []) as ReportRaw[];
  if (rows.length === 0) return { reports: [] };

  const reporterIds = [...new Set(rows.map((row) => str(row.reporter_id)).filter(Boolean))];
  const postIds = [
    ...new Set(
      rows
        .filter((row) => str(row.target_kind) === "video" && isPostId(str(row.target_ref)))
        .map((row) => str(row.target_ref))
    ),
  ];

  const [reporters, posts] = await Promise.all([
    peopleFromIds(reporterIds),
    postIds.length > 0 && supabase
      ? supabase.from("posts").select("id, caption, poster_url").in("id", postIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const reporterById = new Map(reporters.users.map((user) => [user.id, user] as const));
  const postById = new Map(
    ((posts.data ?? []) as { id: string; caption: string; poster_url: string | null }[]).map(
      (post) => [post.id, post] as const
    )
  );

  const reports = rows.map((row) => {
    const reporter = reporterById.get(str(row.reporter_id));
    const post = postById.get(str(row.target_ref));
    const status = str(row.status, "open");
    return {
      id: str(row.id),
      reporterId: str(row.reporter_id),
      reporterHandle: reporter?.handle ?? "cook",
      reporterName: reporter?.name ?? "Cook",
      targetKind: str(row.target_kind, "other"),
      targetRef: (row.target_ref as string | null) ?? null,
      reason: str(row.reason, "No reason given"),
      details: str(row.details),
      status: (status === "hidden" || status === "kept" ? status : "open") as ReportStatus,
      note: str(row.note),
      createdAt: str(row.created_at),
      postCaption: post?.caption ?? null,
      postPoster: post?.poster_url ?? null,
    };
  });

  return { reports };
}

/** Marks a report handled and hides or restores the reported post. */
export async function setReportStatus(
  id: string,
  status: "hidden" | "kept",
  reviewerId: string
): Promise<{ error?: string }> {
  if (!supabase) return { error: NO_CLIENT };

  const { data, error } = await supabase
    .from("reports")
    .update({ status, reviewed_at: new Date().toISOString(), reviewed_by: reviewerId })
    .eq("id", id)
    .select("target_kind, target_ref")
    .single();

  if (error) return { error: safetyError(error.message) };

  const row = data as { target_kind: string; target_ref: string | null } | null;
  if (row?.target_kind === "video" && isPostId(row.target_ref)) {
    const { error: hideError } = await supabase.rpc("set_post_hidden", {
      p_post_id: row.target_ref,
      p_hidden: status === "hidden",
    });
    if (hideError) return { error: safetyError(hideError.message) };
  }

  return {};
}
