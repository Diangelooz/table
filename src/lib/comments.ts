import { supabase } from "./supabase";

/**
 * Comments with replies and likes.
 *
 * The post screen reads this view. Replies are one level deep, so a reply
 * always points at a top comment.
 */

export interface PostComment {
  id: string;
  postId: string;
  parentId: string | null;
  authorId: string;
  authorHandle: string;
  authorName: string;
  authorColor: string;
  body: string;
  createdAt: string;
  likes: number;
  likedByMe: boolean;
}

type Row = Record<string, unknown>;

const COLUMNS = [
  "id",
  "post_id",
  "author_id",
  "body",
  "created_at",
  "parent_id",
  "author_handle",
  "author_name",
  "author_color",
  "likes_count",
  "liked_by_me",
].join(", ");

const NO_CLIENT = "Supabase is not configured.";

/** Names the migration when the new columns and table are missing. */
function commentError(message: string): string {
  if (
    /does not exist|schema cache|Could not find the table|Could not find the .*column/i.test(
      message
    )
  ) {
    return "Run the 0008_comment_social migration, then reload.";
  }
  return message;
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function toComment(row: Row): PostComment {
  return {
    id: str(row.id),
    postId: str(row.post_id),
    parentId: typeof row.parent_id === "string" ? row.parent_id : null,
    authorId: str(row.author_id),
    authorHandle: str(row.author_handle, "cook"),
    authorName: str(row.author_name, "Cook"),
    authorColor: str(row.author_color, "#ff7a1a"),
    body: str(row.body),
    createdAt: str(row.created_at),
    likes: typeof row.likes_count === "number" ? row.likes_count : 0,
    likedByMe: row.liked_by_me === true,
  };
}

/** Oldest first, so replies sit under the comment that started them. */
export async function loadComments(
  postId: string
): Promise<{ comments: PostComment[]; error?: string }> {
  if (!supabase) return { comments: [], error: NO_CLIENT };

  const { data, error } = await supabase
    .from("comments_feed")
    .select(COLUMNS)
    .eq("post_id", postId)
    .order("created_at", { ascending: true })
    .limit(300);

  if (error) return { comments: [], error: commentError(error.message) };
  return { comments: ((data ?? []) as unknown as Row[]).map(toComment) };
}

export async function postComment(input: {
  postId: string;
  authorId: string;
  body: string;
  parentId?: string | null;
}): Promise<{ comment: PostComment | null; error?: string }> {
  if (!supabase) return { comment: null, error: NO_CLIENT };

  const { data, error } = await supabase
    .from("comments")
    .insert({
      post_id: input.postId,
      author_id: input.authorId,
      body: input.body.trim(),
      parent_id: input.parentId ?? null,
    })
    .select("id")
    .single();

  if (error) return { comment: null, error: commentError(error.message) };

  const id = (data as { id: string }).id;
  const { data: row, error: readError } = await supabase
    .from("comments_feed")
    .select(COLUMNS)
    .eq("id", id)
    .single();

  if (readError) return { comment: null, error: readError.message };
  return { comment: toComment(row as unknown as Row) };
}

/** One heart per account. A repeat tap is not an error. */
export async function setCommentLike(
  commentId: string,
  userId: string,
  liked: boolean
): Promise<{ error?: string }> {
  if (!supabase) return { error: NO_CLIENT };

  if (liked) {
    const { error } = await supabase
      .from("comment_likes")
      .insert({ comment_id: commentId, user_id: userId });
    if (error && error.code !== "23505") return { error: commentError(error.message) };
    return {};
  }

  const { error } = await supabase
    .from("comment_likes")
    .delete()
    .eq("comment_id", commentId)
    .eq("user_id", userId);
  return error ? { error: commentError(error.message) } : {};
}
