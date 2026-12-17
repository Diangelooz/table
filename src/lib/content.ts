import type { Creator, Diet, Video, VideoKind } from "../types";
import { supabase } from "./supabase";

/** A post as the feed views it: content plus its author's public profile. */
export interface FeedPost {
  id: string;
  authorId: string;
  authorHandle: string;
  authorName: string;
  authorAvatar: string | null;
  authorAvatarKind: "image" | "video" | "gif";
  authorColor: string;
  caption: string;
  cuisine: string;
  diets: string[];
  kind: VideoKind;
  posterUrl: string | null;
  mediaUrl: string | null;
  mediaKind: "video" | "image";
  durationSeconds: number | null;
  locationLabel: string;
  visibility: "public" | "followers" | "private";
  createdAt: string;
  commentsCount: number;
  recipeId: string | null;
  productId: string | null;
  productBrand: string | null;
  priceCents: number | null;
  sponsored: boolean;
  commentsOff: boolean;
  duetsOff: boolean;
  lat: number | null;
  lng: number | null;
  parentPostId: string | null;
}

export interface FeedComment {
  id: string;
  postId: string;
  authorId: string;
  authorHandle: string;
  authorName: string;
  authorColor: string;
  body: string;
  createdAt: string;
}

export interface NewPost {
  authorId: string;
  caption: string;
  cuisine: string;
  diets: Diet[];
  posterUrl: string | null;
  mediaUrl: string | null;
  mediaKind: "video" | "image";
  durationSeconds: number | null;
  locationLabel: string;
  visibility: "public" | "private";
  recipeId?: string | null;
  productId?: string | null;
  productBrand?: string | null;
  priceCents?: number | null;
  sponsored?: boolean;
  commentsOff?: boolean;
  duetsOff?: boolean;
  lat?: number | null;
  lng?: number | null;
  parentPostId?: string | null;
}

const FEED_COLUMNS = [
  "id",
  "author_id",
  "caption",
  "cuisine",
  "diets",
  "kind",
  "poster_url",
  "media_url",
  "media_kind",
  "duration_seconds",
  "location_label",
  "visibility",
  "created_at",
  "comments_count",
  "recipe_id",
  "product_id",
  "product_brand",
  "price_cents",
  "sponsored",
  "comments_off",
  "duets_off",
  "lat",
  "lng",
  "parent_post_id",
  "author_handle",
  "author_name",
  "author_avatar",
  "author_avatar_kind",
  "author_color",
].join(", ");

const COMMENT_COLUMNS = [
  "id",
  "post_id",
  "author_id",
  "body",
  "created_at",
  "author_handle",
  "author_name",
  "author_color",
].join(", ");

type Row = Record<string, unknown>;

/**
 * Names the migration when the content schema is missing, instead of a 404.
 * New columns get their own file name, so a stale view does not tell the
 * reader to re-run a migration that already ran.
 */
function contentError(message: string): string {
  if (
    /recipe_id|product_id|product_brand|price_cents|comments_off|duets_off|parent_post_id|watched_seconds|post_watch/i.test(
      message
    )
  ) {
    return "Run the 0006_followups migration, then reload the app.";
  }
  if (/does not exist|schema cache|relation|Could not find the table/i.test(message)) {
    return "Run the 0002_posts migration, then reload.";
  }
  return message;
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function optStr(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function bool(value: unknown): boolean {
  return value === true;
}

function toFeedPost(row: Row): FeedPost {
  const avatarKind = str(row.author_avatar_kind, "image");
  return {
    id: str(row.id),
    authorId: str(row.author_id),
    authorHandle: str(row.author_handle, "cook"),
    authorName: str(row.author_name, "Cook"),
    authorAvatar: (row.author_avatar as string | null) ?? null,
    authorAvatarKind: avatarKind === "video" || avatarKind === "gif" ? avatarKind : "image",
    authorColor: str(row.author_color, "#ff7a1a"),
    caption: str(row.caption),
    cuisine: str(row.cuisine),
    diets: Array.isArray(row.diets) ? (row.diets as string[]) : [],
    kind: str(row.kind, "reel") as VideoKind,
    posterUrl: (row.poster_url as string | null) ?? null,
    mediaUrl: (row.media_url as string | null) ?? null,
    mediaKind: str(row.media_kind, "video") === "image" ? "image" : "video",
    durationSeconds: typeof row.duration_seconds === "number" ? row.duration_seconds : null,
    locationLabel: str(row.location_label),
    visibility: str(row.visibility, "public") as FeedPost["visibility"],
    createdAt: str(row.created_at),
    commentsCount: typeof row.comments_count === "number" ? row.comments_count : 0,
    recipeId: optStr(row.recipe_id),
    productId: optStr(row.product_id),
    productBrand: optStr(row.product_brand),
    priceCents: num(row.price_cents),
    sponsored: bool(row.sponsored),
    commentsOff: bool(row.comments_off),
    duetsOff: bool(row.duets_off),
    lat: num(row.lat),
    lng: num(row.lng),
    parentPostId: optStr(row.parent_post_id),
  };
}

function toFeedComment(row: Row): FeedComment {
  return {
    id: str(row.id),
    postId: str(row.post_id),
    authorId: str(row.author_id),
    authorHandle: str(row.author_handle, "cook"),
    authorName: str(row.author_name, "Cook"),
    authorColor: str(row.author_color, "#ff7a1a"),
    body: str(row.body),
    createdAt: str(row.created_at),
  };
}

/** "now", "4m", "3h", "2d", then a date. */
export function relativeTime(iso: string): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 60) return "now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(then).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Real authors look like any other creator once registered with data.ts. */
export function creatorFromPost(post: FeedPost): Creator {
  return {
    id: post.authorId,
    name: post.authorName,
    handle: post.authorHandle,
    bio: "",
    location: post.locationLabel,
    followers: 0,
    color: post.authorColor,
  };
}

const FALLBACK_POSTER = "/media/noodles.jpg";

export function postToVideo(post: FeedPost): Video {
  return {
    id: post.id,
    poster: post.posterUrl ?? FALLBACK_POSTER,
    videoUrl: post.mediaKind === "video" ? post.mediaUrl ?? undefined : undefined,
    creatorId: post.authorId,
    caption: post.caption,
    tags: post.cuisine ? [`#${post.cuisine.toLowerCase().replace(/[^a-z0-9]+/g, "")}`] : [],
    cuisine: post.cuisine || "Home cooking",
    diets: post.diets as Diet[],
    allergens: [],
    kind: post.kind,
    likes: 0,
    comments: post.commentsCount,
    saves: 0,
    shares: 0,
    views: 0,
    duration: post.durationSeconds ?? 30,
    sound: `Original audio, ${post.authorHandle}`,
    locationLabel: post.locationLabel,
    posted: relativeTime(post.createdAt),
    pricePerServing: post.priceCents !== null ? post.priceCents / 100 : undefined,
    recipeId: post.recipeId ?? undefined,
    productId: post.productId ?? undefined,
    parentPostId: post.parentPostId ?? undefined,
    commentsOff: post.commentsOff,
    duetsOff: post.duetsOff,
    sponsored: post.sponsored,
  };
}

export async function fetchFeedPosts(limit = 40): Promise<{ posts: FeedPost[]; error?: string }> {
  if (!supabase) return { posts: [], error: "Supabase is not configured." };

  const { data, error } = await supabase
    .from("posts_feed")
    .select(FEED_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) return { posts: [], error: contentError(error.message) };
  return { posts: ((data ?? []) as unknown as Row[]).map(toFeedPost) };
}

export async function fetchPostsByAuthor(
  authorId: string,
  limit = 24
): Promise<{ posts: FeedPost[]; error?: string }> {
  if (!supabase) return { posts: [], error: "Supabase is not configured." };

  const { data, error } = await supabase
    .from("posts_feed")
    .select(FEED_COLUMNS)
    .eq("author_id", authorId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) return { posts: [], error: contentError(error.message) };
  return { posts: ((data ?? []) as unknown as Row[]).map(toFeedPost) };
}

export async function fetchPost(postId: string): Promise<{ post: FeedPost | null; error?: string }> {
  if (!supabase) return { post: null, error: "Supabase is not configured." };

  const { data, error } = await supabase
    .from("posts_feed")
    .select(FEED_COLUMNS)
    .eq("id", postId)
    .maybeSingle();

  if (error) return { post: null, error: contentError(error.message) };
  return { post: data ? toFeedPost(data as unknown as Row) : null };
}

export async function createPost(
  input: NewPost
): Promise<{ post: FeedPost | null; error?: string }> {
  if (!supabase) return { post: null, error: "Supabase is not configured." };

  const { data, error } = await supabase
    .from("posts")
    .insert({
      author_id: input.authorId,
      caption: input.caption.trim(),
      cuisine: input.cuisine,
      diets: input.diets,
      poster_url: input.posterUrl,
      media_url: input.mediaUrl,
      media_kind: input.mediaKind,
      duration_seconds: input.durationSeconds,
      location_label: input.locationLabel,
      visibility: input.visibility,
      recipe_id: input.recipeId ?? null,
      product_id: input.productId ?? null,
      product_brand: input.productBrand ?? null,
      price_cents: input.priceCents ?? null,
      sponsored: input.sponsored ?? false,
      comments_off: input.commentsOff ?? false,
      duets_off: input.duetsOff ?? false,
      lat: input.lat ?? null,
      lng: input.lng ?? null,
      parent_post_id: input.parentPostId ?? null,
    })
    .select("id")
    .single();

  if (error) return { post: null, error: contentError(error.message) };

  const created = await fetchPost((data as { id: string }).id);
  if (created.error) return { post: null, error: created.error };
  return { post: created.post };
}

export async function deletePost(postId: string): Promise<{ error?: string }> {
  if (!supabase) return { error: "Supabase is not configured." };
  const { error } = await supabase.from("posts").delete().eq("id", postId);
  return error ? { error: error.message } : {};
}

export async function fetchComments(
  postId: string
): Promise<{ comments: FeedComment[]; error?: string }> {
  if (!supabase) return { comments: [], error: "Supabase is not configured." };

  const { data, error } = await supabase
    .from("comments_feed")
    .select(COMMENT_COLUMNS)
    .eq("post_id", postId)
    .order("created_at", { ascending: true })
    .limit(200);

  if (error) return { comments: [], error: contentError(error.message) };
  return { comments: ((data ?? []) as unknown as Row[]).map(toFeedComment) };
}

export async function addComment(
  postId: string,
  body: string,
  authorId: string
): Promise<{ comment: FeedComment | null; error?: string }> {
  if (!supabase) return { comment: null, error: "Supabase is not configured." };

  const { data, error } = await supabase
    .from("comments")
    .insert({ post_id: postId, author_id: authorId, body: body.trim() })
    .select("id")
    .single();

  if (error) return { comment: null, error: contentError(error.message) };

  const id = (data as { id: string }).id;
  const { data: row, error: readError } = await supabase
    .from("comments_feed")
    .select(COMMENT_COLUMNS)
    .eq("id", id)
    .single();

  if (readError) return { comment: null, error: readError.message };
  return { comment: toFeedComment(row as unknown as Row) };
}

export async function fetchFollowingIds(
  userId: string
): Promise<{ ids: string[]; error?: string }> {
  if (!supabase) return { ids: [], error: "Supabase is not configured." };

  const { data, error } = await supabase
    .from("follows")
    .select("followee_id")
    .eq("follower_id", userId);

  if (error) return { ids: [], error: error.message };
  return { ids: ((data ?? []) as { followee_id: string }[]).map((row) => row.followee_id) };
}

export interface FollowUser {
  id: string;
  handle: string;
  name: string;
  color: string;
  avatarUrl: string | null;
  followedAt: string;
}

/** People who follow this user, newest first, the real "new followers" list. */
export async function fetchFollowers(
  userId: string,
  limit = 50
): Promise<{ users: FollowUser[]; error?: string }> {
  if (!supabase) return { users: [], error: "Supabase is not configured." };

  const { data, error } = await supabase
    .from("follows")
    .select("follower_id, created_at")
    .eq("followee_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) return { users: [], error: error.message };

  const rows = (data ?? []) as { follower_id: string; created_at: string }[];
  if (rows.length === 0) return { users: [] };

  const { data: profiles, error: profileError } = await supabase
    .from("profiles_public")
    .select("id, handle, display_name, avatar_url, banner_color")
    .in(
      "id",
      rows.map((row) => row.follower_id)
    );

  if (profileError) return { users: [], error: profileError.message };

  const byId = new Map(((profiles ?? []) as Row[]).map((row) => [str(row.id), row] as const));

  const users = rows.flatMap((row) => {
    const profile = byId.get(row.follower_id);
    if (!profile) return [];
    return [
      {
        id: row.follower_id,
        handle: str(profile.handle, "cook"),
        name: str(profile.display_name, str(profile.handle, "Cook")),
        color: str(profile.banner_color, "#ff7a1a"),
        avatarUrl: (profile.avatar_url as string | null) ?? null,
        followedAt: row.created_at,
      },
    ];
  });

  return { users };
}

/** Posts whose caption, cuisine or place matches the term. */
export async function searchPosts(
  term: string,
  limit = 30
): Promise<{ posts: FeedPost[]; error?: string }> {
  if (!supabase) return { posts: [], error: "Supabase is not configured." };

  const clean = term.replace(/[%,()*]/g, " ").trim();
  if (!clean) return { posts: [] };
  const pattern = `%${clean}%`;

  const { data, error } = await supabase
    .from("posts_feed")
    .select(FEED_COLUMNS)
    .or(
      `caption.ilike.${pattern},cuisine.ilike.${pattern},location_label.ilike.${pattern}`
    )
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) return { posts: [], error: contentError(error.message) };
  return { posts: ((data ?? []) as unknown as Row[]).map(toFeedPost) };
}

export interface CreatorHit {
  id: string;
  handle: string;
  name: string;
  color: string;
  avatarUrl: string | null;
}

/** Cooks whose handle or name matches the term. */
export async function searchCreators(
  term: string,
  limit = 20
): Promise<{ creators: CreatorHit[]; error?: string }> {
  if (!supabase) return { creators: [], error: "Supabase is not configured." };

  const clean = term.replace(/[%,()*]/g, " ").trim();
  if (!clean) return { creators: [] };
  const pattern = `%${clean}%`;

  const { data, error } = await supabase
    .from("profiles_public")
    .select("id, handle, display_name, banner_color, avatar_url")
    .or(`handle.ilike.${pattern},display_name.ilike.${pattern}`)
    .limit(limit);

  if (error) return { creators: [], error: error.message };
  return {
    creators: ((data ?? []) as Row[]).map((row) => ({
      id: str(row.id),
      handle: str(row.handle, "cook"),
      name: str(row.display_name, "Cook"),
      color: str(row.banner_color, "#ff7a1a"),
      avatarUrl: (row.avatar_url as string | null) ?? null,
    })),
  };
}

/** Hydrate a list of ids, for duet parents and shared links. */
export async function fetchPostsByIds(
  ids: string[]
): Promise<{ posts: FeedPost[]; error?: string }> {
  if (!supabase || ids.length === 0) return { posts: [] };

  const { data, error } = await supabase
    .from("posts_feed")
    .select(FEED_COLUMNS)
    .in("id", ids.slice(0, 50));

  if (error) return { posts: [], error: contentError(error.message) };
  return { posts: ((data ?? []) as unknown as Row[]).map(toFeedPost) };
}

export async function setFollow(
  followerId: string,
  followeeId: string,
  follow: boolean
): Promise<{ error?: string }> {
  if (!supabase) return { error: "Supabase is not configured." };

  if (follow) {
    const { error } = await supabase
      .from("follows")
      .insert({ follower_id: followerId, followee_id: followeeId });
    if (error && error.code !== "23505") return { error: error.message };
    return {};
  }

  const { error } = await supabase
    .from("follows")
    .delete()
    .eq("follower_id", followerId)
    .eq("followee_id", followeeId);
  return error ? { error: error.message } : {};
}
