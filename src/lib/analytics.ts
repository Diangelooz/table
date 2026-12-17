import { supabase } from "./supabase";

/** Kinds the client writes. Comments are counted by the database. */
export type PostEventKind = "like" | "save" | "share";

export interface PostStats {
  views: number;
  likes: number;
  saves: number;
  shares: number;
  comments: number;
}

export interface AuthorPostStats extends PostStats {
  id: string;
  poster: string | null;
  caption: string;
  createdAt: string;
}

export interface ViewDay {
  day: string;
  views: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Seed ids like v-kfc are not posts, so they are never tracked. */
function trackable(postId: string): boolean {
  return Boolean(supabase) && UUID.test(postId);
}

function emptyStats(): PostStats {
  return { views: 0, likes: 0, saves: 0, shares: 0, comments: 0 };
}

/** First day of the range, or null for all time. */
function rangeStart(days: number): string | null {
  if (!days) return null;
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));
  return start.toISOString().slice(0, 10);
}

function dayLabel(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** One view per viewer per post per day. A repeat is a duplicate, not an error. */
export async function logPostView(postId: string): Promise<void> {
  if (!trackable(postId)) return;
  await supabase!.from("post_events").insert({ post_id: postId, kind: "view" });
}

export async function logPostEvent(postId: string, kind: PostEventKind): Promise<void> {
  if (!trackable(postId)) return;
  await supabase!.from("post_events").insert({ post_id: postId, kind });
}

export async function removePostEvent(postId: string, kind: "like" | "save"): Promise<void> {
  if (!trackable(postId)) return;
  await supabase!.from("post_events").delete().eq("post_id", postId).eq("kind", kind);
}

/** Counts for a set of posts, keyed by post id. */
export async function fetchPostStats(
  postIds: string[]
): Promise<{ stats: Map<string, PostStats>; error?: string }> {
  const stats = new Map<string, PostStats>();
  if (!supabase || postIds.length === 0) return { stats };

  const { data, error } = await supabase
    .from("post_stats")
    .select("post_id, views, likes, saves, shares, comments")
    .in("post_id", postIds);

  if (error) return { stats, error: error.message };

  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const id = String(row.post_id ?? "");
    if (!id) continue;
    stats.set(id, {
      views: Number(row.views ?? 0),
      likes: Number(row.likes ?? 0),
      saves: Number(row.saves ?? 0),
      shares: Number(row.shares ?? 0),
      comments: Number(row.comments ?? 0),
    });
  }

  return { stats };
}

type DailyRow = { kind: string; total: number; event_day?: string; post_id?: string };

/** Event kinds are singular, stat keys are plural. */
const KIND_KEY: Record<string, keyof PostStats> = {
  view: "views",
  like: "likes",
  save: "saves",
  share: "shares",
  comment: "comments",
};

async function fetchDaily(
  userId: string,
  days: number,
  columns: string
): Promise<{ rows: DailyRow[]; error?: string }> {
  if (!supabase) return { rows: [], error: "Supabase is not configured." };

  let query = supabase.from("post_events_daily").select(columns).eq("author_id", userId);
  const start = rangeStart(days);
  if (start) query = query.gte("event_day", start);

  const { data, error } = await query;
  if (error) return { rows: [], error: error.message };
  return { rows: (data ?? []) as unknown as DailyRow[] };
}

/** Views, likes, saves, shares and comments for the author's posts. */
export async function fetchAuthorStats(
  userId: string,
  days: number
): Promise<{ stats: PostStats; error?: string }> {
  const stats = emptyStats();
  const { rows, error } = await fetchDaily(userId, days, "kind, total");
  if (error) return { stats, error };

  for (const row of rows) {
    const key = KIND_KEY[row.kind];
    if (key) stats[key] += Number(row.total ?? 0);
  }
  return { stats };
}

/** Zero-filled view counts for the last `days` days, oldest first. */
export async function fetchAuthorViewDays(
  userId: string,
  days = 7
): Promise<{ days: ViewDay[]; error?: string }> {
  const filled: ViewDay[] = [];
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));

  for (let i = 0; i < days; i += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    filled.push({ day: dayLabel(date), views: 0 });
  }

  const { rows, error } = await fetchDaily(userId, days, "kind, total, event_day");
  if (error) return { days: filled, error };

  const byDay = new Map(filled.map((entry) => [entry.day, entry]));
  for (const row of rows) {
    if (row.kind !== "view") continue;
    const entry = byDay.get(String(row.event_day ?? ""));
    if (entry) entry.views += Number(row.total ?? 0);
  }

  return { days: filled };
}

/** The watch views come from 0006_followups.sql. */
function watchError(message: string): string {
  if (/does not exist|schema cache|relation|Could not find the table/i.test(message)) {
    return "Run the 0006_followups migration, then reload.";
  }
  return message;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Adds the seconds watched to the viewer's own view row for today.
 * The row is created by logPostView, so a missing row is not an error.
 */
export async function logWatch(postId: string, seconds: number): Promise<void> {
  if (!trackable(postId)) return;
  if (!Number.isFinite(seconds)) return;
  const value = Math.max(0, Math.min(3600, Math.round(seconds)));
  if (value <= 0) return;

  await supabase!
    .from("post_events")
    .update({ watched_seconds: value })
    .eq("post_id", postId)
    .eq("kind", "view")
    .eq("event_day", today());
}

export interface AuthorWatch {
  views: number;
  avgSeconds: number;
  completion: number;
}

/** Average watch and completion for all the author's public posts. */
export async function fetchAuthorWatch(
  userId: string
): Promise<AuthorWatch & { error?: string }> {
  const empty: AuthorWatch = { views: 0, avgSeconds: 0, completion: 0 };
  if (!supabase) return { ...empty, error: "Supabase is not configured." };

  const { data, error } = await supabase
    .from("post_watch")
    .select("views, watched_seconds, completion_percent")
    .eq("author_id", userId);

  if (error) return { ...empty, error: watchError(error.message) };

  let views = 0;
  let watched = 0;
  let completionWeighted = 0;

  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const count = Number(row.views ?? 0);
    views += count;
    watched += Number(row.watched_seconds ?? 0);
    completionWeighted += Number(row.completion_percent ?? 0) * count;
  }

  return {
    views,
    avgSeconds: views > 0 ? Math.round(watched / views) : 0,
    completion: views > 0 ? Math.round(completionWeighted / views) : 0,
  };
}

/** Per post average watch and completion, for the top posts list. */
export async function fetchWatchByPost(
  userId: string
): Promise<Map<string, { avgSeconds: number; completion: number }>> {
  const map = new Map<string, { avgSeconds: number; completion: number }>();
  if (!supabase) return map;

  const { data, error } = await supabase
    .from("post_watch")
    .select("post_id, avg_watched_seconds, completion_percent")
    .eq("author_id", userId);

  if (error) return map;

  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const id = String(row.post_id ?? "");
    if (!id) continue;
    map.set(id, {
      avgSeconds: Number(row.avg_watched_seconds ?? 0),
      completion: Number(row.completion_percent ?? 0),
    });
  }

  return map;
}

export async function fetchAuthorPostStats(
  userId: string,
  days: number,
  limit = 5
): Promise<{ posts: AuthorPostStats[]; error?: string }> {
  if (!supabase) return { posts: [], error: "Supabase is not configured." };

  const { data: rows, error: postError } = await supabase
    .from("posts")
    .select("id, poster_url, caption, created_at")
    .eq("author_id", userId)
    .order("created_at", { ascending: false })
    .limit(24);

  if (postError) return { posts: [], error: postError.message };

  const posts = (rows ?? []) as { id: string; poster_url: string | null; caption: string; created_at: string }[];
  if (posts.length === 0) return { posts: [] };

  const { rows: daily, error: dailyError } = await fetchDaily(
    userId,
    days,
    "post_id, kind, total"
  );
  if (dailyError) return { posts: [], error: dailyError };

  const byPost = new Map<string, PostStats>();
  for (const post of posts) byPost.set(post.id, emptyStats());

  for (const row of daily) {
    const stats = byPost.get(String(row.post_id ?? ""));
    if (!stats) continue;
    const key = KIND_KEY[row.kind];
    if (key) stats[key] += Number(row.total ?? 0);
  }

  const merged = posts.map((post) => ({
    id: post.id,
    poster: post.poster_url,
    caption: post.caption,
    createdAt: post.created_at,
    ...(byPost.get(post.id) ?? emptyStats()),
  }));

  merged.sort((a, b) => b.views - a.views || Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { posts: merged.slice(0, limit) };
}
