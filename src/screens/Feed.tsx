import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  commentsFor,
  creatorById,
  currentUserId,
  feedOrder,
  productById,
  recipeById,
  registerCreators,
  spotById,
  videoById,
  videos,
} from "../data";
import {
  fetchPostStats,
  logPostEvent,
  logPostView,
  logWatch,
  removePostEvent,
  type PostStats,
} from "../lib/analytics";
import {
  addNotInterested,
  isHiddenBySignal,
  loadSignals,
  rankLivePosts,
  type FeedSignals,
} from "../lib/rank";
import {
  addComment,
  creatorFromPost,
  fetchComments,
  fetchFeedPosts,
  postToVideo,
  relativeTime,
  type FeedComment,
  type FeedPost,
} from "../lib/content";
import { loadBlockedMap, loadMuteMap } from "../lib/safety";
import { navigate } from "../router";
import { useStore, type MyPost } from "../store";
import { FollowPrompt } from "../FollowPrompt";
import { suggestCooks } from "../suggestCooks";
import type { Comment, Video } from "../types";
import { Avatar, Chip, Icon, Sheet, Stars, Verified } from "../ui";
import { formatCount, priceLabel } from "../utils";
import { LocationSheet, ShareSheet } from "../sheets";
import { buildTaste, rankVideos, tasteSummary, type Taste } from "../personalize";

type FeedTab = "foryou" | "following" | "nearby";
type SheetState = "comments" | "share" | "location" | "taste" | null;

// Seeded videos fill a thin live feed, so a new account never lands on an
// almost empty screen. Each one carries a Demo label in the player.
const demoVideos: Video[] = videos.map((v) => ({ ...v, demo: true }));
const DEMO_FILL = 6;

export default function Feed() {
  const store = useStore();
  const [tab, setTab] = useState<FeedTab>("foryou");
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [selected, setSelected] = useState<Video | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const activeIndexRef = useRef(0);

  const taste = useMemo(
    () => buildTaste(store.liked, store.savedVideos, store.recipeBox, store.following),
    [store.liked, store.savedVideos, store.recipeBox, store.following]
  );

  // Signed in with a real project: the feed is the posts table. The seeded
  // prototype feed stays for the signed-out demo.
  const live = store.authConfigured && store.signedIn;
  const [livePosts, setLivePosts] = useState<FeedPost[] | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [signalSet, setSignals] = useState<FeedSignals>(() => loadSignals());
  const [stats, setStats] = useState<Map<string, PostStats>>(new Map());
  // Blocks and mutes made on another device still apply here.
  const [remoteBlocked, setRemoteBlocked] = useState<Record<string, boolean>>({});
  const setMuted = store.setMuted;

  useEffect(() => {
    if (!live || !store.userId) return;
    let active = true;
    void loadBlockedMap(store.userId).then(({ blocked }) => {
      if (active) setRemoteBlocked(blocked);
    });
    void loadMuteMap(store.userId).then(({ muted }) => {
      if (!active) return;
      for (const id of Object.keys(muted)) setMuted(id, true);
    });
    return () => {
      active = false;
    };
  }, [live, store.userId, setMuted]);

  // Real counters decide the order, so the feed needs them before it ranks.
  useEffect(() => {
    if (!live || !livePosts || livePosts.length === 0) {
      setStats(new Map());
      return;
    }
    let active = true;
    void fetchPostStats(livePosts.map((p) => p.id)).then(({ stats: next }) => {
      if (active) setStats(next);
    });
    return () => {
      active = false;
    };
  }, [live, livePosts]);

  useEffect(() => {
    if (!live || !store.userId) {
      setLivePosts(null);
      return;
    }
    let active = true;
    setLivePosts(null);
    setFeedError(null);

    void fetchFeedPosts().then(({ posts, error }) => {
      if (!active) return;
      if (error) {
        // Keep livePosts null so the error state renders instead of an empty
        // feed that claims nobody has posted.
        setFeedError(error);
        setLivePosts(null);
        return;
      }
      registerCreators(posts.map(creatorFromPost));
      setLivePosts(posts);
    });

    return () => {
      active = false;
    };
  }, [live, store.userId]);

  const pool = useMemo<Video[]>(() => {
    const allow = (list: Video[]) =>
      list.filter((v) => !store.blocked[v.creatorId] && !store.muted[v.creatorId]);
    if (live) {
      // Wait for the real posts first, so a demo never starts the session.
      if (!livePosts) return [];
      const hidden = (creatorId: string) =>
        Boolean(store.blocked[creatorId] || store.muted[creatorId] || remoteBlocked[creatorId]);
      const visible = (livePosts ?? []).filter(
        (p) => !hidden(p.authorId) && !isHiddenBySignal(p, signalSet)
      );
      if (tab === "following") {
        const real = rankLivePosts({
          // Own posts stay out, so Following means people you follow.
          posts: visible.filter((p) => store.following[p.authorId]),
          stats,
          following: store.following,
          taste,
          signals: signalSet,
        }).map(postToVideo);
        // A followed demo cook still shows here.
        const demos = demoVideos.filter((v) => store.following[v.creatorId] && !hidden(v.creatorId));
        return [...real, ...demos];
      }
      const chosen = tab === "nearby" ? visible.filter((p) => Boolean(p.locationLabel)) : visible;
      const real = rankLivePosts({
        posts: chosen,
        stats,
        following: store.following,
        taste,
        signals: signalSet,
      }).map(postToVideo);
      const fillCount = tab === "nearby" ? 0 : Math.max(0, DEMO_FILL - real.length);
      const fill = demoVideos
        .filter((v) => !hidden(v.creatorId) && !store.following[v.creatorId])
        .slice(0, fillCount);
      return [...real, ...fill];
    }

    const feed = feedOrder.map(videoById).filter((v): v is Video => Boolean(v));
    if (tab === "following") return feed.filter((v) => store.following[v.creatorId]);
    if (tab === "nearby") {
      return feed.filter((v) => {
        const spot = spotById(v.spotId);
        return spot ? spot.distanceKm <= 2.5 : v.locationLabel.includes("Brooklyn");
      });
    }
    const mine = store.myPosts.map((post) => toVideo(post));
    return allow([...mine, ...feed]);
  }, [
    tab,
    live,
    livePosts,
    store.myPosts,
    store.following,
    store.blocked,
    store.muted,
    store.location.label,
    store.userId,
    remoteBlocked,
    stats,
    signalSet,
    taste,
  ]);

  // Three cooks to offer when the Following tab is empty.
  const suggested = useMemo(
    () => suggestCooks(store.following, store.blocked, store.muted),
    [store.following, store.blocked, store.muted]
  );

  // Live posts are already ordered by real numbers. The seeded feed keeps its
  // own transparent ranking.
  const ranked = useMemo(
    () => (live ? pool.map((video) => ({ video })) : rankVideos(pool, taste, store.following)),
    [live, pool, taste, store.following]
  );

  // Turning the Nearby tab off while it is open should land somewhere real.
  useEffect(() => {
    if (!store.prefs.nearbyFeed && tab === "nearby") setTab("foryou");
  }, [store.prefs.nearbyFeed, tab]);

  const [queue, setQueue] = useState<Video[]>(() => ranked.map((entry) => entry.video));
  const mounted = useRef(false);
  const lastTab = useRef<FeedTab>(tab);

  // One view per post per session, after two seconds on screen.
  useEffect(() => {
    if (!live || !store.userId) return;
    const video = queue[active];
    // A cook watching their own post is not a view.
    if (!video || paused || video.creatorId === store.userId) return;
    const key = `table:view:${video.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(key, "1");
      } catch {
        // A blocked session store only costs a duplicate view.
      }
      void logPostView(video.id);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [live, store.userId, queue, active, paused]);

  // Seconds watched, so the author sees more than a two second view count.
  const watchRef = useRef<{ id: string; startedAt: number; seconds: number } | null>(null);

  useEffect(() => {
    if (!live) return;
    const video = queue[active];
    if (!video) return;
    const current = watchRef.current;
    if (current && current.id !== video.id) {
      const total = current.seconds + (Date.now() - current.startedAt) / 1000;
      if (total >= 1) void logWatch(current.id, total);
      watchRef.current = null;
    }
    if (!watchRef.current) {
      watchRef.current = { id: video.id, startedAt: Date.now(), seconds: 0 };
    }
  }, [live, queue, active]);

  useEffect(() => {
    const current = watchRef.current;
    if (!current) return;
    if (paused) {
      current.seconds += (Date.now() - current.startedAt) / 1000;
    }
    current.startedAt = Date.now();
  }, [paused]);

  useEffect(
    () => () => {
      const current = watchRef.current;
      if (!current) return;
      const total = current.seconds + (Date.now() - current.startedAt) / 1000;
      if (total >= 1) void logWatch(current.id, total);
    },
    []
  );

  // Re-rank the queue after a like/save/follow, but never yank the video that
  // is currently on screen: keep what the viewer has already seen, re-order the
  // rest, and only then let them swipe into the refreshed tail.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      lastTab.current = tab;
      setQueue(ranked.map((entry) => entry.video));
      return;
    }
    if (lastTab.current !== tab) {
      lastTab.current = tab;
      setQueue(ranked.map((entry) => entry.video));
      activeIndexRef.current = 0;
      setActive(0);
      setPaused(false);
      scroller.current?.scrollTo({ top: 0 });
      return;
    }
    setQueue((prev) => {
      const keepCount = Math.min(prev.length, Math.max(1, activeIndexRef.current + 1));
      const keep = prev.slice(0, keepCount);
      const seen = new Set(keep.map((v) => v.id));
      const tail = ranked.map((entry) => entry.video).filter((v) => !seen.has(v.id));
      const next = [...keep, ...tail];
      if (next.length === prev.length && next.every((v, i) => v.id === prev[i]?.id)) return prev;
      return next;
    });
    setPulse(true);
  }, [ranked, tab]);

  useEffect(() => {
    if (!pulse) return;
    const timer = window.setTimeout(() => setPulse(false), 2600);
    return () => window.clearTimeout(timer);
  }, [pulse]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el || el.clientHeight === 0) return;
    const next = Math.round(el.scrollTop / el.clientHeight);
    activeIndexRef.current = next;
    if (next !== active) {
      setActive(next);
      setPaused(false);
    }
  };

  const open = (video: Video, target: "comments" | "share") => {
    setSelected(video);
    setSheet(target);
  };

  const openTaste = () => setSheet("taste");

  const swipeStart = useRef<{ x: number; y: number; time: number } | null>(null);

  const openActiveProfile = () => {
    const current = queue[active] ?? queue[0];
    if (current) navigate(`creator/${current.creatorId}`);
  };

  const beginSwipe = (x: number, y: number) => {
    swipeStart.current = { x, y, time: Date.now() };
  };

  const endSwipe = (x: number, y: number) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start) return;
    const dx = x - start.x;
    const dy = y - start.y;
    if (Date.now() - start.time > 800) return;
    if (dx < -64 && Math.abs(dx) > Math.abs(dy) * 1.4) openActiveProfile();
  };

  return (
    <div className="feed">
      <div className="feed-top">
        <button className="loc-icon" onClick={() => setSheet("location")} aria-label="Your location">
          <Icon name="pin" size={16} />
        </button>
        <div className="feed-tabs" role="tablist">
          {(
            [
              { key: "following", label: "Following" },
              { key: "foryou", label: "For You" },
              ...(store.prefs.nearbyFeed ? [{ key: "nearby" as FeedTab, label: "Nearby" }] : []),
            ] as { key: FeedTab; label: string }[]
          ).map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              className={tab === t.key ? "active" : ""}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="feed-top-right">
          <button className="icon-btn ghost-light" aria-label="Search" onClick={() => navigate("search")}>
            <Icon name="search" size={19} />
          </button>
          <button className="icon-btn ghost-light" aria-label="Inbox" onClick={() => navigate("inbox")}>
            <Icon name="bell" size={19} />
            <span className="notif-dot" />
          </button>
        </div>
      </div>

      <div className="feed-subtop">
        <button className={`taste-pill${pulse ? " pulse" : ""}`} onClick={openTaste}>
          <Icon name="sparkle" size={12} />
          <span>{tasteSummary(taste)}</span>
          {taste.totalSignals > 0 && <b>{taste.totalSignals}</b>}
        </button>
        {pulse && <span className="taste-updated">Updating For You…</span>}
      </div>

      <div
        className="feed-scroller"
        ref={scroller}
        onScroll={onScroll}
        onTouchStart={(e) => beginSwipe(e.touches[0].clientX, e.touches[0].clientY)}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0];
          if (t) endSwipe(t.clientX, t.clientY);
        }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button === 0) beginSwipe(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (e.pointerType === "mouse") endSwipe(e.clientX, e.clientY);
        }}
      >
        {live && livePosts === null ? (
          <div className="reel reel-empty">
            <div className="reel-empty-inner">
              <h3>{feedError ? "The feed could not load" : "Loading the feed…"}</h3>
              {feedError && <p>{feedError}</p>}
            </div>
          </div>
        ) : queue.length === 0 ? (
          <div className="reel reel-empty">
            <div className="reel-empty-inner">
              <span className="empty-icon">
                <Icon name={live ? "camera" : "users"} size={26} />
              </span>
              <h3>
                {tab === "following"
                  ? "You're not following anyone yet"
                  : live
                    ? tab === "nearby"
                      ? "No posts nearby yet"
                      : "No posts yet"
                    : "Nothing here yet"}
              </h3>
              {tab === "following" && live && suggested.length > 0 && (
                <div className="follow-suggest">
                  {suggested.map((c) => (
                    <div className="follow-suggest-row" key={c.id}>
                      <Avatar name={c.name} color={c.color} size={36} />
                      <div>
                        <strong>{c.name}</strong>
                        <span className="muted small">@{c.handle}</span>
                      </div>
                      <button
                        className={`btn btn-sm ${store.following[c.id] ? "btn-ghost" : "btn-primary"}`}
                        onClick={() => {
                          store.toggleFollow(c.id);
                          store.toast(
                            store.following[c.id]
                              ? `Unfollowed @${c.handle}`
                              : `Following @${c.handle}`
                          );
                        }}
                      >
                        {store.following[c.id] ? "Following" : "Follow"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <button
                className="btn btn-primary"
                onClick={() => {
                  if (tab === "following") {
                    setTab("foryou");
                    return;
                  }
                  if (live) navigate("create");
                  else openTaste();
                }}
              >
                {tab === "following" ? "Browse For You" : live ? "Post your first video" : "Tune my feed"}
              </button>
            </div>
          </div>
        ) : (
          queue.map((video, i) => (
            <Reel
              key={video.id}
              video={video}
              isActive={i === active}
              paused={i === active && paused}
              onTogglePause={() => setPaused((p) => !p)}
              onComments={() => open(video, "comments")}
              onShare={() => open(video, "share")}
              isLiked={Boolean(store.liked[video.id])}
              isSaved={Boolean(store.savedVideos[video.id])}
              isFollowing={Boolean(store.following[video.creatorId])}
              onLike={() => {
                const willLike = !store.liked[video.id];
                store.toggleLike(video.id);
                if (live && store.userId) {
                  void (willLike
                    ? logPostEvent(video.id, "like")
                    : removePostEvent(video.id, "like"));
                }
                store.toast(willLike ? "Liked" : "Like removed");
              }}
              onSave={() => {
                const willSave = !store.savedVideos[video.id];
                store.toggleSavedVideo(video.id);
                if (live && store.userId) {
                  void (willSave
                    ? logPostEvent(video.id, "save")
                    : removePostEvent(video.id, "save"));
                }
                store.toast(willSave ? "Saved" : "Removed from Saved");
              }}
              onFollow={() => {
                const willFollow = !store.following[video.creatorId];
                store.toggleFollow(video.creatorId);
                store.toast(
                  willFollow
                    ? `Following @${creatorById(video.creatorId).handle}`
                    : `Unfollowed @${creatorById(video.creatorId).handle}`
                );
              }}
            />
          ))
        )}
      </div>

      {live && <FollowPrompt />}

      {selected && (
        <>
          <CommentsSheet
            open={sheet === "comments"}
            video={selected}
            live={live}
            userId={store.userId}
            blocked={remoteBlocked}
            onClose={() => setSheet(null)}
          />
          <ShareSheet
            open={sheet === "share"}
            onClose={() => setSheet(null)}
            title={selected.caption}
            sponsored={selected.sponsored}
            postId={live && isRealPostId(selected.id) ? selected.id : undefined}
            duetsOff={selected.duetsOff}
            authorId={live ? selected.creatorId : undefined}
            authorHandle={creatorById(selected.creatorId).handle}
            onNotInterested={() => {
              setSignals(addNotInterested({ postId: selected.id }));
              setQueue((prev) => prev.filter((entry) => entry.id !== selected.id));
            }}
          />
        </>
      )}
      <LocationSheet open={sheet === "location"} onClose={() => setSheet(null)} />
      <TasteSheet
        open={sheet === "taste"}
        onClose={() => setSheet(null)}
        taste={taste}
        onRefresh={() => {
          setQueue(ranked.map((entry) => entry.video));
          activeIndexRef.current = 0;
          setActive(0);
          setPaused(false);
          scroller.current?.scrollTo({ top: 0 });
          setSheet(null);
          store.toast("For You re-ranked");
        }}
        onReset={() => {
          store.resetTaste();
          store.toast("Personalization reset");
        }}
      />
    </div>
  );
}

const POST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Seed ids like v-kfc are demo videos, not posts in the database. */
function isRealPostId(id: string): boolean {
  return POST_ID.test(id);
}

function toVideo(post: MyPost): Video {
  return {
    id: post.id,
    poster: post.poster,
    creatorId: currentUserId,
    caption: post.caption || "New from my kitchen.",
    tags: ["#newpost"],
    cuisine: post.cuisine,
    diets: post.diets as Video["diets"],
    allergens: [],
    kind: "reel",
    likes: 0,
    comments: 0,
    saves: 0,
    shares: 0,
    views: 0,
    duration: 30,
    sound: "Original audio · dara.cooks",
    locationLabel: post.locationLabel ?? "",
    posted: "now",
    recipeId: post.recipeId,
    spotId: post.spotId,
    productId: post.productId,
    sponsored: post.sponsored,
  };
}

/** Real uploaded clips play here; seeded prototypes stay as animated stills. */
function ReelVideo({
  src,
  poster,
  playing,
  onClick,
}: {
  src: string;
  poster: string;
  playing: boolean;
  onClick: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (playing) void el.play().catch(() => {});
    else el.pause();
  }, [playing]);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      className={`reel-media reel-video${playing ? "" : " is-paused"}`}
      loop
      muted
      playsInline
      preload="metadata"
      onClick={onClick}
    />
  );
}

function Reel({
  video,
  isActive,
  paused,
  onTogglePause,
  onComments,
  onShare,
  onLike,
  onSave,
  onFollow,
  isLiked,
  isSaved,
  isFollowing,
}: {
  video: Video;
  isActive: boolean;
  paused: boolean;
  onTogglePause: () => void;
  onComments: () => void;
  onShare: () => void;
  onLike: () => void;
  onSave: () => void;
  onFollow: () => void;
  isLiked: boolean;
  isSaved: boolean;
  isFollowing: boolean;
}) {
  const { prefs } = useStore();
  const creator = creatorById(video.creatorId);
  const recipe = recipeById(video.recipeId);
  const spot = spotById(video.spotId);
  const product = productById(video.productId);
  const [burst, setBurst] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const captionRef = useRef<HTMLParagraphElement>(null);
  const tapTimer = useRef<number | null>(null);

  // A caption gets a chevron only when it actually overflows the one-line clamp.
  useLayoutEffect(() => {
    if (expanded) return;
    const el = captionRef.current;
    if (!el) return;
    setCanExpand(el.scrollHeight > el.clientHeight + 2);
  }, [video.caption, expanded]);

  useEffect(() => {
    return () => {
      if (tapTimer.current) window.clearTimeout(tapTimer.current);
    };
  }, []);

  const onMediaTap = () => {
    if (tapTimer.current) {
      window.clearTimeout(tapTimer.current);
      tapTimer.current = null;
      if (!isLiked) onLike();
      setBurst((b) => b + 1);
      if (prefs.haptics && navigator.vibrate) navigator.vibrate(8);
      return;
    }
    tapTimer.current = window.setTimeout(() => {
      tapTimer.current = null;
      onTogglePause();
    }, 230);
  };

  const isOwn = video.creatorId === currentUserId;

  return (
    <article className="reel" aria-label={`Video by ${creator.name}`}>
      {video.videoUrl ? (
        <ReelVideo
          src={video.videoUrl}
          poster={video.poster}
          playing={isActive && !paused}
          onClick={onMediaTap}
        />
      ) : (
        <img
          src={video.poster}
          alt=""
          className={`reel-media${paused ? " is-paused" : ""}`}
          style={{ animationPlayState: isActive && !paused ? "running" : "paused" }}
          onClick={onMediaTap}
          draggable={false}
        />
      )}
      <div className="reel-scrim" onClick={onMediaTap} />
      <div className="reel-top-fade" />

      {paused && (
        <span className="reel-paused" aria-hidden="true">
          <Icon name="play" size={30} filled />
        </span>
      )}
      {burst > 0 && <span key={burst} className="heart-burst" aria-hidden="true" />}

      <div className="reel-rail">
        <div className="rail-profile">
          <button
            className="rail-avatar"
            onClick={() => navigate(`creator/${creator.id}`)}
            aria-label={`Open @${creator.handle}'s profile`}
          >
            <Avatar name={creator.name} color={creator.color} size={42} />
          </button>
          {!isOwn && (
            <button
              className={`rail-plus${isFollowing ? " following" : ""}`}
              onClick={onFollow}
              aria-label={isFollowing ? `Unfollow @${creator.handle}` : `Follow @${creator.handle}`}
            >
              <Icon name={isFollowing ? "check" : "plus"} size={12} strokeWidth={2.8} />
            </button>
          )}
        </div>
        <button className={`rail-btn${isLiked ? " on" : ""}`} onClick={onLike} aria-label="Like">
          <span className="rail-circle">
            <Icon name="heart" size={25} filled={isLiked} />
          </span>
          <b>{formatCount(video.likes + (isLiked ? 1 : 0))}</b>
        </button>
        <button className="rail-btn" onClick={onComments} aria-label="Comments">
          <span className="rail-circle">
            <Icon name="comment" size={25} />
          </span>
          <b>{formatCount(video.comments)}</b>
        </button>
        <button className={`rail-btn${isSaved ? " on" : ""}`} onClick={onSave} aria-label="Save">
          <span className="rail-circle">
            <Icon name="bookmark" size={24} filled={isSaved} />
          </span>
          <b>{isSaved ? "Saved" : formatCount(video.saves)}</b>
        </button>
        <button className="rail-btn" onClick={onShare} aria-label="Share">
          <span className="rail-circle">
            <Icon name="share" size={23} />
          </span>
          <b>{formatCount(video.shares)}</b>
        </button>
        <div className="rail-disc" style={{ borderColor: creator.color }}>
          <Avatar name={creator.name} color={creator.color} size={38} />
        </div>
      </div>

      <div className="reel-meta">
        {video.sponsored && (
          <span className="sponsored-pill">
            <Icon name="tag" size={12} /> Sponsored · Paid partnership
          </span>
        )}

        <div className="reel-author-row">
          <button className="reel-author" onClick={() => navigate(`creator/${creator.id}`)}>
            @{creator.handle} {creator.verified && <Verified />}
          </button>
          {video.demo && <span className="demo-pill">Demo</span>}
          {spot ? (
            <button className="reel-place" onClick={() => navigate(`spot/${spot.id}`)}>
              <Icon name="pin" size={11} />
              <span>{spot.name}</span>
            </button>
          ) : video.locationLabel ? (
            <span className="reel-place">
              <Icon name="pin" size={11} />
              <span>{video.locationLabel}</span>
            </span>
          ) : null}
        </div>

        <div className="reel-caption-row">
          <p
            ref={captionRef}
            className={`reel-caption${expanded ? " expanded" : ""}`}
            onClick={() => {
              if (canExpand) setExpanded((e) => !e);
            }}
          >
            {video.caption}{" "}
            {video.tags.map((t) => (
              <span key={t} className="hashtag">
                {t}{" "}
              </span>
            ))}
          </p>
          {canExpand && (
            <button
              className={`caption-toggle${expanded ? " expanded" : ""}`}
              onClick={() => setExpanded((e) => !e)}
              aria-label={expanded ? "Show less" : "Show more"}
              aria-expanded={expanded}
            >
              <Icon name="chevron" size={13} />
            </button>
          )}
        </div>

        <div className="reel-tags">
          {video.cuisine && <Chip active>{video.cuisine}</Chip>}
          {video.diets.slice(0, 2).map((d) => (
            <Chip key={d}>{d}</Chip>
          ))}
          {video.price && <Chip>{priceLabel(video.price)}</Chip>}
          {video.pricePerServing !== undefined && (
            <Chip>${video.pricePerServing} a serving</Chip>
          )}
          {video.rating && <Stars value={video.rating} />}
          {video.badges?.map((b) => (
            <span key={b} className="badge-honest">
              {b}
            </span>
          ))}
        </div>

        {(recipe || product) && (
          <div className="attach-mini-row">
            {recipe && (
              <button className="attach-mini" onClick={() => navigate(`recipe/${video.id}`)}>
                <Icon name="book" size={12} /> Recipe · {recipe.prepMin + recipe.cookMin} min
              </button>
            )}
            {product && (
              <button className="attach-mini" onClick={() => navigate(`shop/${product.id}`)}>
                <Icon name="cart" size={12} /> {product.sponsored ? "Sponsored" : "Shop"} · ${product.price}
              </button>
            )}
          </div>
        )}

        <div className="reel-sound reel-sound-simple">
          <Icon name="music" size={13} />
          <span className="marquee">
            <span>{video.sound}</span>
          </span>
        </div>
      </div>

      <div className="reel-progress">
        <i key={`${video.id}-${isActive}`} style={{ animationPlayState: isActive && !paused ? "running" : "paused" }} />
      </div>
    </article>
  );
}

interface CommentView {
  id: string;
  author: string;
  handle: string;
  text: string;
  time: string;
  likes: number;
  color?: string;
}

function CommentsSheet({
  open,
  video,
  live,
  userId,
  blocked,
  onClose,
}: {
  open: boolean;
  video: Video;
  live: boolean;
  userId: string | null;
  blocked: Record<string, boolean>;
  onClose: () => void;
}) {
  const { toast, profile } = useStore();
  const seeded = live ? [] : commentsFor(video.id);
  const [added, setAdded] = useState<Comment[]>([]);
  const [remote, setRemote] = useState<FeedComment[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const creator = creatorById(video.creatorId);

  // A real post's thread lives in the comments table, oldest first.
  useEffect(() => {
    if (!live || !open) return;
    let active = true;
    void fetchComments(video.id).then(({ comments }) => {
      if (active) setRemote(comments);
    });
    return () => {
      active = false;
    };
  }, [live, open, video.id]);

  const list: CommentView[] = live
    ? remote
        .filter((c) => !blocked[c.authorId])
        .map((c) => ({
        id: c.id,
        author: c.authorName,
        handle: c.authorHandle,
        text: c.body,
        time: relativeTime(c.createdAt),
        likes: 0,
        color: c.authorColor,
      }))
    : [...added, ...seeded].map((c) => ({
        id: c.id,
        author: c.author,
        handle: c.handle,
        text: c.text,
        time: c.time,
        likes: c.likes,
      }));

  const send = () => {
    if (!text.trim() || sending) return;

    if (live) {
      if (!userId) {
        toast("Sign in to comment");
        return;
      }
      setSending(true);
      void addComment(video.id, text, userId).then(({ comment, error }) => {
        setSending(false);
        if (error) {
          toast(error);
          return;
        }
        if (comment) setRemote((prev) => [...prev, comment]);
        setText("");
        toast("Comment posted");
      });
      return;
    }

    setAdded((prev) => [
      {
        id: `new-${Date.now()}`,
        videoId: video.id,
        author: profile.displayName || "You",
        handle: profile.username || "you",
        text: text.trim(),
        time: "now",
        likes: 0,
      },
      ...prev,
    ]);
    setText("");
    toast("Comment posted");
  };

  return (
    <Sheet open={open} onClose={onClose} title={`${formatCount(Math.max(video.comments, list.length))} comments`} full>
      <div className="comments">
        <div className="comments-list">
          {list.length === 0 && (
            <div className="comments-empty">
              <p>No comments yet.</p>
            </div>
          )}
          {list.map((c) => (
            <div className="comment" key={c.id}>
              <Avatar
                name={c.author}
                color={c.color ?? (c.handle === creator.handle ? creator.color : "#6b5a4a")}
                size={34}
              />
              <div className="comment-main">
                <div className="comment-head">
                  <strong>@{c.handle}</strong>
                  {c.handle === creator.handle && <span className="creator-tag">Creator</span>}
                  <span className="comment-time">{c.time}</span>
                </div>
                <p>{c.text}</p>
                <div className="comment-actions">
                  <button onClick={() => toast("Reply thread opened")}>Reply</button>
                  <button className={liked[c.id] ? "on" : ""} onClick={() => setLiked((l) => ({ ...l, [c.id]: !l[c.id] }))}>
                    <Icon name="heart" size={13} filled={liked[c.id]} /> {c.likes + (liked[c.id] ? 1 : 0)}
                  </button>
                </div>
              </div>
            </div>
          ))}
          <div className="comments-cta">
            <Icon name="sparkle" size={16} />
            <span>Creators can pin a recipe question to the top of this thread.</span>
          </div>
        </div>

        {live && video.commentsOff ? (
          <p className="fine-print comments-closed">Comments are off for this post.</p>
        ) : (
        <form
          className="comment-composer"
          onSubmit={(e) => {
            e.preventDefault();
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
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Ask @${creator.handle} something…`}
            aria-label="Add a comment"
          />
          <button type="submit" className="send-btn" disabled={!text.trim()} aria-label="Post comment">
            <Icon name="send" size={18} />
          </button>
        </form>
        )}
      </div>
    </Sheet>
  );
}

function TasteSheet({
  open,
  onClose,
  taste,
  onRefresh,
  onReset,
}: {
  open: boolean;
  onClose: () => void;
  taste: Taste;
  onRefresh: () => void;
  onReset: () => void;
}) {
  const max = taste.cuisines[0]?.score ?? 1;
  return (
    <Sheet open={open} onClose={onClose} title="Your For You" full>
      <div className="taste">
        <div className="taste-stats">
          <div>
            <strong>{taste.likedCount}</strong>
            <span>likes</span>
          </div>
          <div>
            <strong>{taste.savedCount}</strong>
            <span>saved videos</span>
          </div>
          <div>
            <strong>{taste.recipeCount}</strong>
            <span>recipes saved</span>
          </div>
          <div>
            <strong>{taste.followingCount}</strong>
            <span>following</span>
          </div>
        </div>

        <h4 className="section-label">Cuisines you lean into</h4>
        {taste.cuisines.length === 0 ? (
          <p className="muted small">No signals yet.</p>
        ) : (
          <div className="taste-bars">
            {taste.cuisines.slice(0, 5).map((c) => (
              <div className="taste-bar" key={c.name}>
                <div className="taste-bar-head">
                  <span>{c.name}</span>
                  <b>{c.score}</b>
                </div>
                <div className="taste-track">
                  <i style={{ width: `${Math.max(10, (c.score / max) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}

        <h4 className="section-label">Creators in your mix</h4>
        {taste.creators.length === 0 ? (
          <p className="muted small">No creators yet.</p>
        ) : (
          <div className="chip-row">
            {taste.creators.slice(0, 6).map((c) => (
              <Chip key={c.name} active>
                @{creatorById(c.name).handle}
              </Chip>
            ))}
          </div>
        )}

        <div className="taste-actions">
          <button className="btn btn-primary" onClick={onRefresh}>
            <Icon name="sparkle" size={16} /> Re-rank my feed
          </button>
          <button className="btn btn-ghost" onClick={onReset}>
            Reset personalization
          </button>
        </div>
        <p className="fine-print">Reset clears likes and follows. Saves and your recipe box stay.</p>
      </div>
    </Sheet>
  );
}
