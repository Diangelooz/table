import { supabase } from "./supabase";
import type { FeedPost, CreatorHit } from "./content";
import type { PostStats } from "./analytics";

/**
 * Ranking for real posts, and the "not interested" controls.
 *
 * The score is deliberately simple and readable. Every part can be explained
 * in one sentence, and no model is involved.
 */

export interface TasteLike {
  cuisines: { name: string; score: number }[];
  creators: { name: string; score: number }[];
}

export interface FeedSignals {
  posts: string[];
  creators: string[];
  cuisines: string[];
}

export interface RankInput {
  posts: FeedPost[];
  stats?: Map<string, PostStats>;
  following?: Set<string> | string[] | Record<string, boolean>;
  taste?: TasteLike | null;
  seen?: Set<string>;
  signals?: FeedSignals;
  now?: number;
}

const STORAGE_KEY = "table.feed.signals.v1";
const MAX_PER_LIST = 200;

/** A post with no plays still gets a fair rate, so one view cannot win by luck. */
const VIEW_FLOOR = 3;

export function emptySignals(): FeedSignals {
  return { posts: [], creators: [], cuisines: [] };
}

function trim(list: string[]): string[] {
  return [...new Set(list.filter(Boolean))].slice(-MAX_PER_LIST);
}

export function loadSignals(): FeedSignals {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptySignals();
    const parsed = JSON.parse(raw) as Partial<FeedSignals>;
    return {
      posts: Array.isArray(parsed.posts) ? trim(parsed.posts.map(String)) : [],
      creators: Array.isArray(parsed.creators) ? trim(parsed.creators.map(String)) : [],
      cuisines: Array.isArray(parsed.cuisines) ? trim(parsed.cuisines.map(String)) : [],
    };
  } catch {
    return emptySignals();
  }
}

export function saveSignals(signals: FeedSignals): FeedSignals {
  const clean: FeedSignals = {
    posts: trim(signals.posts),
    creators: trim(signals.creators),
    cuisines: trim(signals.cuisines),
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Private mode or a full store. The feed still works without it.
  }
  return clean;
}

/** Hides one post, one cook, or one cuisine. Returns the new signals. */
export function addNotInterested(input: {
  postId?: string;
  creatorId?: string;
  cuisine?: string;
}): FeedSignals {
  const signals = loadSignals();
  if (input.postId) signals.posts.push(input.postId);
  if (input.creatorId) signals.creators.push(input.creatorId);
  if (input.cuisine) signals.cuisines.push(input.cuisine.trim().toLowerCase());
  return saveSignals(signals);
}

export function isHiddenBySignal(
  post: Pick<FeedPost, "id" | "authorId" | "cuisine">,
  signals: FeedSignals
): boolean {
  if (signals.posts.includes(post.id)) return true;
  if (signals.creators.includes(post.authorId)) return true;
  const cuisine = post.cuisine.trim().toLowerCase();
  return Boolean(cuisine) && signals.cuisines.includes(cuisine);
}

export function clearSignals(): FeedSignals {
  const empty = emptySignals();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
  return empty;
}

/** Stable tie break, so equal posts keep an order between renders. */
function hash(id: string): number {
  let value = 0;
  for (let i = 0; i < id.length; i += 1) value = (value * 31 + id.charCodeAt(i)) % 100000;
  return value / 100000;
}

function isFollowed(
  post: FeedPost,
  following: RankInput["following"]
): boolean {
  if (!following) return false;
  if (following instanceof Set) return following.has(post.authorId);
  if (Array.isArray(following)) return following.includes(post.authorId);
  return Boolean((following as Record<string, boolean>)[post.authorId]);
}

function ageDays(createdAt: string, now: number): number {
  const then = Date.parse(createdAt);
  if (!Number.isFinite(then)) return 7;
  return Math.max(0, (now - then) / 86400000);
}

/**
 * score = 100 + quality (log of engagement per view) + recency (7 day half
 * feel) + follow boost + cuisine and creator taste - 40 when already seen.
 */
export function scoreLivePost(
  post: FeedPost,
  input: RankInput,
  cuisineScore: Map<string, number>,
  creatorScore: Map<string, number>
): number {
  const stats = input.stats?.get(post.id);
  const views = stats?.views ?? 0;
  const actions =
    (stats?.likes ?? 0) +
    (stats?.saves ?? 0) * 1.5 +
    (stats?.shares ?? 0) * 2 +
    (stats?.comments ?? 0) * 1.5;
  const rate = actions / Math.max(views, VIEW_FLOOR);
  const quality = 25 * Math.log1p(rate * 10);

  const days = ageDays(post.createdAt, input.now ?? Date.now());
  const recency = 30 * Math.exp(-days / 3);

  const follow = isFollowed(post, input.following) ? 35 : 0;
  const cuisine = (cuisineScore.get(post.cuisine) ?? 0) * 8;
  const creator = (creatorScore.get(post.authorId) ?? 0) * 4;
  const seen = input.seen?.has(post.id) ? -40 : 0;

  return 100 + quality + recency + follow + cuisine + creator + seen + hash(post.id);
}

/**
 * Real posts, best first. Hidden posts are dropped, followed cooks and the
 * viewer's cuisines float up, and posts already seen this session sink.
 */
export function rankLivePosts(input: RankInput): FeedPost[] {
  const signals = input.signals ?? loadSignals();
  const cuisineScore = new Map((input.taste?.cuisines ?? []).map((c) => [c.name, c.score]));
  const creatorScore = new Map((input.taste?.creators ?? []).map((c) => [c.name, c.score]));

  return input.posts
    .filter((post) => !isHiddenBySignal(post, signals))
    .map((post) => ({ post, score: scoreLivePost(post, input, cuisineScore, creatorScore) }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.post);
}

/**
 * Cooks to follow: not the viewer, not already followed, most followed first.
 * One query, so it is cheap enough for the feed header.
 */
export async function suggestCreators(
  userId: string,
  followingIds: string[],
  limit = 8
): Promise<CreatorHit[]> {
  if (!supabase) return [];

  const excluded = new Set([userId, ...followingIds]);
  const { data, error } = await supabase
    .from("profiles_public")
    .select("id, handle, display_name, banner_color, avatar_url")
    .order("followers", { ascending: false })
    .limit(40);

  if (error || !data) return [];

  return (data as Record<string, unknown>[])
    .filter((row) => !excluded.has(String(row.id ?? "")))
    .slice(0, Math.max(1, Math.min(limit, 20)))
    .map((row) => ({
      id: String(row.id ?? ""),
      handle: String(row.handle ?? "cook"),
      name: String(row.display_name ?? "Cook"),
      color: String(row.banner_color ?? "#ff7a1a"),
      avatarUrl: (row.avatar_url as string | null) ?? null,
    }));
}
