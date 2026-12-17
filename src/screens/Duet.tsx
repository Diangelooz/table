import { useEffect, useState } from "react";
import { fetchPost, type FeedPost } from "../lib/content";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { goBack, navigate } from "../router";
import { useStore } from "../store";
import { Avatar, EmptyState, Icon, ScreenHeader } from "../ui";

interface DuetRow {
  id: string;
  caption: string;
  posterUrl: string | null;
  handle: string;
  name: string;
}

function startsWith(handle: string): string {
  return handle.startsWith("@") ? handle : `@${handle}`;
}

export default function Duet({ id }: { id: string }) {
  const { signedIn, userId } = useStore();
  const [parent, setParent] = useState<FeedPost | null>(null);
  const [duets, setDuets] = useState<DuetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setParent(null);
    setDuets([]);

    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    void fetchPost(id).then(async ({ post, error: postError }) => {
      if (!active) return;
      if (postError) {
        setError(postError);
        setLoading(false);
        return;
      }
      setParent(post);
      setLoading(false);
      if (!post || !supabase) return;

      const { data } = await supabase
        .from("posts_feed")
        .select("id, caption, poster_url, author_handle, author_name")
        .eq("parent_post_id", post.id)
        .order("created_at", { ascending: false })
        .limit(24);

      if (!active) return;
      const rows = (data ?? []) as {
        id: string;
        caption: string;
        poster_url: string | null;
        author_handle: string;
        author_name: string;
      }[];
      setDuets(
        rows.map((row) => ({
          id: row.id,
          caption: row.caption,
          posterUrl: row.poster_url,
          handle: row.author_handle,
          name: row.author_name,
        }))
      );
    });

    return () => {
      active = false;
    };
  }, [id]);

  if (!isSupabaseConfigured) {
    return (
      <div className="screen detail-screen">
        <ScreenHeader title="Duet" onBack={() => goBack("feed")} />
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
        <ScreenHeader title="Duet" onBack={() => goBack("feed")} />
        <div className="auth-loading">
          <span className="spinner" />
          <span>Loading duet…</span>
        </div>
      </div>
    );
  }

  if (!parent) {
    return (
      <div className="screen detail-screen">
        <ScreenHeader title="Duet" onBack={() => goBack("feed")} />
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

  const ownPost = Boolean(userId) && parent.authorId === userId;
  const blocked = parent.duetsOff ? "Duets are off for this post." : ownPost ? "You cannot duet your own post." : "";
  const canRecord = signedIn && Boolean(userId) && !blocked;

  return (
    <div className="screen detail-screen">
      <ScreenHeader title="Duet" onBack={() => goBack("feed")} />

      <button
        className="detail-creator-id"
        onClick={() => navigate(`creator/${parent.authorId}`)}
        style={{ padding: "0 16px" }}
      >
        <Avatar name={parent.authorName} color={parent.authorColor} size={40} src={parent.authorAvatar} />
        <span>
          <span className="handle">{startsWith(parent.authorHandle)}</span>
          <span className="muted small">{parent.authorName}</span>
        </span>
      </button>

      <div className="video-hero">
        {parent.mediaKind === "video" && parent.mediaUrl ? (
          <video
            className="hero-img"
            src={parent.mediaUrl}
            poster={parent.posterUrl ?? undefined}
            controls
            playsInline
            preload="metadata"
          />
        ) : (
          <img className="hero-img" src={parent.posterUrl ?? "/media/noodles.jpg"} alt="" />
        )}
        <div className="hero-shade" />
      </div>

      <div className="detail-body">
        <p className="detail-caption">{parent.caption}</p>

        <button
          className="btn btn-primary btn-block"
          disabled={!canRecord}
          onClick={() => navigate(`create/${parent.id}`)}
        >
          <Icon name="plus" size={18} /> Record your side
        </button>

        <p className="muted small">
          {blocked
            ? blocked
            : !signedIn
              ? "Sign in to record a duet."
              : "Your clip posts on its own and links back to this one."}
        </p>

        <div className="card-head">
          <h2>{duets.length === 0 ? "No duets yet" : `${duets.length} ${duets.length === 1 ? "duet" : "duets"}`}</h2>
          <button className="text-btn" onClick={() => navigate(`post/${parent.id}`)}>
            Open post
          </button>
        </div>

        {duets.length > 0 && (
          <div className="h-scroll">
            {duets.map((duet) => (
              <button key={duet.id} className="mini-video" onClick={() => navigate(`post/${duet.id}`)}>
                <img src={duet.posterUrl ?? "/media/noodles.jpg"} alt="" />
                <span className="mini-video-meta">
                  <strong>{startsWith(duet.handle)}</strong>
                  <span className="muted small">{duet.caption}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
