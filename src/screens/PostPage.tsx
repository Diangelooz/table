import { useEffect, useRef, useState, type CSSProperties } from "react";
import { fetchPost, relativeTime, type FeedPost } from "../lib/content";
import {
  loadComments,
  postComment,
  setCommentLike,
  type PostComment,
} from "../lib/comments";
import { isSupabaseConfigured } from "../lib/supabase";
import { logPostEvent, logPostView, removePostEvent } from "../lib/analytics";
import { sharePost } from "../lib/links";
import { goBack, navigate } from "../router";
import { useStore } from "../store";
import { ShareSheet } from "../sheets";
import { Avatar, Chip, EmptyState, Icon, ScreenHeader } from "../ui";

/** "$12" or "$12.50", from cents. */
function money(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

const mediaBox: CSSProperties = {
  margin: "10px 16px 0",
  borderRadius: 18,
  overflow: "hidden",
  background: "#000",
};

const actionRow: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 18,
  padding: "12px 2px 4px",
};

const actionButton: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  background: "none",
  border: 0,
  padding: 0,
  font: "inherit",
  color: "inherit",
  cursor: "pointer",
};

const commentActions: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 16,
  marginTop: 4,
  fontSize: 11.5,
  color: "var(--muted, #9a9aa4)",
};

const replyBanner: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  margin: "4px 0 6px",
  padding: "6px 10px",
  borderRadius: 999,
  background: "rgba(255, 122, 26, 0.12)",
  border: "1px solid rgba(255, 122, 26, 0.35)",
  fontSize: 12,
};

/** One comment or reply, with a heart and a reply button. */
function CommentRow({
  comment,
  canReply,
  onLike,
  onReply,
}: {
  comment: PostComment;
  canReply: boolean;
  onLike: (comment: PostComment) => void;
  onReply: (comment: PostComment) => void;
}) {
  return (
    <div className="comment">
      <Avatar name={comment.authorName} color={comment.authorColor} size={34} />
      <div className="comment-main">
        <div className="comment-head">
          <strong>@{comment.authorHandle}</strong>
          <span className="comment-time">{relativeTime(comment.createdAt)}</span>
        </div>
        <p>{comment.body}</p>
        <div style={commentActions}>
          <button
            style={actionButton}
            className={comment.likedByMe ? "on" : ""}
            onClick={() => onLike(comment)}
            aria-pressed={comment.likedByMe}
            aria-label={comment.likedByMe ? "Remove like" : "Like comment"}
          >
            <Icon name="heart" size={14} filled={comment.likedByMe} />
            {comment.likes > 0 ? comment.likes : "Like"}
          </button>
          {canReply && (
            <button style={actionButton} onClick={() => onReply(comment)}>
              Reply
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PostPage({ id }: { id: string }) {
  const { userId, signedIn, toast, profile } = useStore();
  const [post, setPost] = useState<FeedPost | null>(null);
  const [parent, setParent] = useState<FeedPost | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [liked, setLiked] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const seen = useRef<string | null>(null);
  // One write per comment at a time, so a fast double tap cannot invert.
  const pendingLikes = useRef<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setPost(null);
    setParent(null);
    setComments([]);

    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    void fetchPost(id).then(async ({ post: found, error: postError }) => {
      if (!active) return;
      if (postError) {
        setError(postError);
        setLoading(false);
        return;
      }
      if (!found) {
        setLoading(false);
        return;
      }

      setPost(found);
      setLoading(false);

      const [thread, duetParent] = await Promise.all([
        loadComments(found.id),
        found.parentPostId ? fetchPost(found.parentPostId) : Promise.resolve({ post: null }),
      ]);
      if (!active) return;
      setComments(thread.comments);
      if (duetParent.post) setParent(duetParent.post);
    });

    return () => {
      active = false;
    };
  }, [id]);

  // One view per open, counted after two seconds on the page.
  useEffect(() => {
    if (!post || seen.current === post.id) return;
    const timer = window.setTimeout(() => {
      seen.current = post.id;
      void logPostView(post.id);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [post]);

  const onLike = () => {
    if (!post) return;
    const next = !liked;
    setLiked(next);
    if (next) void logPostEvent(post.id, "like");
    else void removePostEvent(post.id, "like");
  };

  const onShare = async () => {
    if (!post) return;
    const result = await sharePost(post.id, post.caption || "A TABLE post");
    if (result === "copied") toast("Link copied");
    if (result === "failed") toast("Could not share");
    if (result === "shared") void logPostEvent(post.id, "share");
  };

  const send = () => {
    if (!post || !text.trim() || sending) return;
    if (!signedIn || !userId) {
      toast("Sign in to comment");
      return;
    }
    setSending(true);
    void postComment({
      postId: post.id,
      authorId: userId,
      body: text,
      parentId: replyTo?.id ?? null,
    }).then(({ comment, error: commentError }) => {
      setSending(false);
      if (commentError) {
        toast(commentError);
        return;
      }
      if (comment) {
        setComments((prev) => [...prev, comment]);
        setPost((row) => (row ? { ...row, commentsCount: row.commentsCount + 1 } : row));
      }
      setText("");
      setReplyTo(null);
    });
  };

  /** One heart per account. The count moves now and rolls back on a write error. */
  const likeComment = (comment: PostComment) => {
    if (!signedIn || !userId) {
      toast("Sign in to like a comment");
      return;
    }
    if (pendingLikes.current.has(comment.id)) return;
    pendingLikes.current.add(comment.id);
    const next = !comment.likedByMe;
    // Both the optimistic step and the rollback count from the row as read.
    const apply = (likedNow: boolean) =>
      setComments((prev) =>
        prev.map((row) =>
          row.id === comment.id
            ? {
                ...row,
                likedByMe: likedNow,
                likes: Math.max(
                  0,
                  comment.likes + (likedNow ? 1 : 0) - (comment.likedByMe ? 1 : 0)
                ),
              }
            : row
        )
      );
    apply(next);
    void setCommentLike(comment.id, userId, next).then(({ error: likeError }) => {
      pendingLikes.current.delete(comment.id);
      if (!likeError) return;
      apply(!next);
      toast(likeError);
    });
  };

  const startReply = (comment: PostComment) => {
    setReplyTo(comment);
    inputRef.current?.focus();
  };

  if (!isSupabaseConfigured) {
    return (
      <div className="screen detail-screen">
        <ScreenHeader title="Post" onBack={() => goBack("feed")} />
        <EmptyState
          icon="lock"
          title="Supabase is not set up"
          body="Add your project keys to .env.local, then reload."
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="screen detail-screen">
        <ScreenHeader title="Post" onBack={() => goBack("feed")} />
        <div className="auth-loading">
          <span className="spinner" />
          <span>Loading post…</span>
        </div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="screen detail-screen">
        <ScreenHeader title="Post" onBack={() => goBack("feed")} />
        <EmptyState
          icon="video"
          title="Post not available"
          body={error ?? "It was removed, or it is private."}
          action={
            <button className="btn btn-primary" onClick={() => navigate("feed")}>
              Back to feed
            </button>
          }
        />
      </div>
    );
  }

  const authorLink = `creator/${post.authorId}`;

  return (
    <div className="screen detail-screen">
      <ScreenHeader
        title="Post"
        onBack={() => goBack("feed")}
        right={
          <>
            <button className="icon-btn" onClick={() => void onShare()} aria-label="Share">
              <Icon name="share" size={19} />
            </button>
            <button
              className="icon-btn"
              onClick={() => setMenuOpen(true)}
              aria-label="More actions"
            >
              <Icon name="more" size={19} />
            </button>
          </>
        }
      />

      <button
        className="detail-creator-id"
        onClick={() => navigate(authorLink)}
        style={{ padding: "0 16px" }}
      >
        <Avatar name={post.authorName} color={post.authorColor} size={40} src={post.authorAvatar} />
        <span>
          <span className="handle">@{post.authorHandle}</span>
          <span className="muted small">
            {post.authorName} · {relativeTime(post.createdAt)}
            {post.locationLabel ? ` · ${post.locationLabel}` : ""}
          </span>
        </span>
      </button>

      {parent && (
        <button
          className="attach-mini"
          onClick={() => navigate(`post/${parent.id}`)}
          style={{ margin: "8px 16px 0" }}
        >
          <Icon name="repost" size={12} /> Duet with @{parent.authorHandle}
        </button>
      )}

      <div style={mediaBox}>
        {post.mediaKind === "video" && post.mediaUrl ? (
          <video
            src={post.mediaUrl}
            poster={post.posterUrl ?? undefined}
            controls
            playsInline
            preload="metadata"
            style={{ width: "100%", display: "block", maxHeight: "62vh", background: "#000" }}
          />
        ) : (
          <img
            src={post.posterUrl ?? "/media/noodles.jpg"}
            alt=""
            style={{ width: "100%", display: "block" }}
          />
        )}
      </div>

      <div className="detail-body">
        {post.sponsored && (
          <span className="sponsored-pill">
            <Icon name="tag" size={12} /> Sponsored
          </span>
        )}

        <p className="detail-caption">{post.caption}</p>

        <div className="hero-tags" style={{ marginBottom: 6 }}>
          {post.cuisine && <Chip>{post.cuisine}</Chip>}
          {post.diets.slice(0, 3).map((diet) => (
            <Chip key={diet}>{diet}</Chip>
          ))}
          {post.priceCents !== null && <Chip>{money(post.priceCents)} per serving</Chip>}
        </div>

        <div style={actionRow}>
          <button
            style={actionButton}
            className={liked ? "on" : ""}
            onClick={onLike}
            aria-pressed={liked}
            aria-label="Like"
          >
            <Icon name="heart" size={20} filled={liked} /> Like
          </button>
          <button
            style={actionButton}
            onClick={() => void onShare()}
            aria-label="Share"
          >
            <Icon name="share" size={19} /> Share
          </button>
          <span className="muted small">
            {post.commentsCount} {post.commentsCount === 1 ? "comment" : "comments"}
          </span>
        </div>

        <h4 className="section-label">Comments</h4>

        {post.commentsOff && <p className="muted small">Comments are off.</p>}

        <div className="comments-list">
          {comments.length === 0 && !post.commentsOff && (
            <div className="comments-empty">
              <p>No comments yet.</p>
            </div>
          )}
          {comments
            .filter((comment) => !comment.parentId)
            .map((comment) => (
              <div key={comment.id}>
                <CommentRow
                  comment={comment}
                  canReply={!post.commentsOff}
                  onLike={likeComment}
                  onReply={startReply}
                />
                {comments
                  .filter((reply) => reply.parentId === comment.id)
                  .map((reply) => (
                    <div key={reply.id} style={{ marginLeft: 38 }}>
                      <CommentRow
                        comment={reply}
                        canReply={false}
                        onLike={likeComment}
                        onReply={startReply}
                      />
                    </div>
                  ))}
              </div>
            ))}
        </div>

        {!post.commentsOff && (
          <>
            {replyTo && (
              <div style={replyBanner}>
                <span>
                  Replying to <strong>@{replyTo.authorHandle}</strong>
                </span>
                <button
                  type="button"
                  style={actionButton}
                  onClick={() => setReplyTo(null)}
                  aria-label="Cancel reply"
                >
                  <Icon name="close" size={14} />
                </button>
              </div>
            )}
            <form
              className="comment-composer"
              onSubmit={(event) => {
                event.preventDefault();
                send();
              }}
            >
              <Avatar
                name={profile.displayName || "You"}
                color="#FF7A1A"
                size={32}
                src={profile.avatarPoster}
                kind={profile.avatarKind}
              />
              <input
                ref={inputRef}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder={
                  replyTo ? `Reply to @${replyTo.authorHandle}…` : `Ask @${post.authorHandle} something…`
                }
                aria-label={replyTo ? `Reply to @${replyTo.authorHandle}` : "Add a comment"}
              />
              <button
                type="submit"
                className="send-btn"
                disabled={!text.trim() || sending}
                aria-label="Post comment"
              >
                <Icon name="send" size={18} />
              </button>
            </form>
          </>
        )}
      </div>

      <ShareSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={post.caption}
        sponsored={post.sponsored}
        postId={post.id}
        duetsOff={post.duetsOff}
        authorId={post.authorId}
        authorHandle={post.authorHandle}
      />
    </div>
  );
}
