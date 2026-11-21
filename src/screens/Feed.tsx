import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  commentsFor,
  creatorById,
  feedOrder,
  productById,
  recipeById,
  spotById,
  videoById,
  currentUserId,
} from "../data";
import { navigate } from "../router";
import { useStore, type MyPost } from "../store";
import type { Comment, Video } from "../types";
import { Avatar, Chip, Icon, Sheet, Stars, Verified } from "../ui";
import { formatCount, priceLabel } from "../utils";
import { LocationSheet, ShareSheet } from "../sheets";
import { buildTaste, rankVideos, tasteSummary, type Taste } from "../personalize";

type FeedTab = "foryou" | "following" | "nearby";
type SheetState = "comments" | "share" | "location" | "taste" | null;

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

  const pool = useMemo<Video[]>(() => {
    const feed = feedOrder.map(videoById).filter((v): v is Video => Boolean(v));
    if (tab === "following") return feed.filter((v) => store.following[v.creatorId]);
    if (tab === "nearby") {
      return feed.filter((v) => {
        const spot = spotById(v.spotId);
        return spot ? spot.distanceKm <= 2.5 : v.locationLabel.includes("Brooklyn");
      });
    }
    const mine = store.myPosts.map((post) => toVideo(post, store.location.label));
    return [...mine, ...feed];
  }, [tab, store.myPosts, store.following, store.location.label]);

  const ranked = useMemo(() => rankVideos(pool, taste, store.following), [pool, taste, store.following]);

  const [queue, setQueue] = useState<Video[]>(() => ranked.map((entry) => entry.video));
  const mounted = useRef(false);
  const lastTab = useRef<FeedTab>(tab);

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
              { key: "nearby", label: "Nearby" },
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
          <button className="icon-btn ghost-light" aria-label="Inbox" onClick={() => navigate("inbox")}>
            <Icon name="bell" size={19} />
            <span className="notif-dot" />
          </button>
          <button className="icon-btn ghost-light" aria-label="Local spots" onClick={() => navigate("spots")}>
            <Icon name="storefront" size={20} />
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
        {queue.length === 0 ? (
          <div className="reel reel-empty">
            <div className="reel-empty-inner">
              <span className="empty-icon">
                <Icon name="users" size={26} />
              </span>
              <h3>{tab === "following" ? "You're not following anyone yet" : "Nothing here yet"}</h3>
              <p>
                {tab === "following"
                  ? "Follow a creator and their newest cooks land here first."
                  : "Try another tab, or tune your For You."}
              </p>
              <button className="btn btn-primary" onClick={() => (tab === "following" ? setTab("foryou") : openTaste())}>
                {tab === "following" ? "Browse For You" : "Tune my feed"}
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
                store.toast(
                  willLike
                    ? `Liked — For You will show more ${video.cuisine}`
                    : "Like removed — taste signals updated"
                );
              }}
              onSave={() => {
                const willSave = !store.savedVideos[video.id];
                store.toggleSavedVideo(video.id);
                store.toast(
                  willSave
                    ? `Saved — more ${video.cuisine} in For You`
                    : "Removed from Saved"
                );
              }}
              onFollow={() => {
                const willFollow = !store.following[video.creatorId];
                store.toggleFollow(video.creatorId);
                store.toast(
                  willFollow
                    ? `Following @${creatorById(video.creatorId).handle} — their videos move up`
                    : `Unfollowed @${creatorById(video.creatorId).handle}`
                );
              }}
            />
          ))
        )}
      </div>

      {selected && (
        <>
          <CommentsSheet open={sheet === "comments"} video={selected} onClose={() => setSheet(null)} />
          <ShareSheet
            open={sheet === "share"}
            onClose={() => setSheet(null)}
            title={selected.caption}
            sponsored={selected.sponsored}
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
          store.toast("For You re-ranked from your current taste");
        }}
        onReset={() => {
          store.resetTaste();
          store.toast("Personalization reset — For You starts fresh");
        }}
      />
    </div>
  );
}

function toVideo(post: MyPost, locationLabel: string): Video {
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
    sound: "Original audio — dara.cooks",
    locationLabel,
    posted: "now",
    recipeId: post.recipeId,
    spotId: post.spotId,
    productId: post.productId,
    sponsored: post.sponsored,
  };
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
      if (navigator.vibrate) navigator.vibrate(8);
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
      <img
        src={video.poster}
        alt=""
        className={`reel-media${paused ? " is-paused" : ""}`}
        style={{ animationPlayState: isActive && !paused ? "running" : "paused" }}
        onClick={onMediaTap}
        draggable={false}
      />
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
          {spot ? (
            <button className="reel-place" onClick={() => navigate(`spot/${spot.id}`)}>
              <Icon name="pin" size={11} />
              <span>{spot.name}</span>
            </button>
          ) : (
            <span className="reel-place">
              <Icon name="pin" size={11} />
              <span>{video.locationLabel}</span>
            </span>
          )}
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
          <Chip active>{video.cuisine}</Chip>
          {video.diets.slice(0, 2).map((d) => (
            <Chip key={d}>{d}</Chip>
          ))}
          {video.price && <Chip>{priceLabel(video.price)}</Chip>}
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

function CommentsSheet({ open, video, onClose }: { open: boolean; video: Video; onClose: () => void }) {
  const { toast } = useStore();
  const seeded = commentsFor(video.id);
  const [added, setAdded] = useState<Comment[]>([]);
  const [text, setText] = useState("");
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const creator = creatorById(video.creatorId);

  const all = [...added, ...seeded];

  const send = () => {
    if (!text.trim()) return;
    setAdded((prev) => [
      {
        id: `new-${Date.now()}`,
        videoId: video.id,
        author: "Dara Osei",
        handle: "dara.cooks",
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
    <Sheet open={open} onClose={onClose} title={`${formatCount(video.comments + added.length)} comments`} full>
      <div className="comments">
        <div className="comments-list">
          {all.length === 0 && (
            <div className="comments-empty">
              <p>Be the first to comment. Ask about the recipe — creators answer the top comment.</p>
            </div>
          )}
          {all.map((c) => (
            <div className="comment" key={c.id}>
              <Avatar name={c.author} color={c.handle === creator.handle ? creator.color : "#6b5a4a"} size={34} />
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

        <form
          className="comment-composer"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <Avatar name="Dara Osei" color="#FF7A1A" size={32} />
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
        <p className="muted small">
          Your feed is ranked from what you like, save and follow — not from a hidden model. Every interaction reshapes
          the next videos, and the cards tell you why they're there.
        </p>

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
          <p className="muted small">Nothing yet. Like or save a video and this fills in immediately.</p>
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
          <p className="muted small">Follow a creator and their videos jump ahead in For You.</p>
        ) : (
          <div className="chip-row">
            {taste.creators.slice(0, 6).map((c) => (
              <Chip key={c.name} active>
                @{creatorById(c.name).handle}
              </Chip>
            ))}
          </div>
        )}

        <div className="taste-how">
          <div>
            <Icon name="heart" size={16} />
            <p>
              <strong>Like</strong> weights that cuisine and creator, and the next cards re-rank.
            </p>
          </div>
          <div>
            <Icon name="bookmark" size={16} />
            <p>
              <strong>Save</strong> counts double — saving a recipe adds that cuisine to your taste.
            </p>
          </div>
          <div>
            <Icon name="users" size={16} />
            <p>
              <strong>Follow</strong> pushes new videos from that creator to the front of For You and Following.
            </p>
          </div>
        </div>

        <div className="taste-actions">
          <button className="btn btn-primary" onClick={onRefresh}>
            <Icon name="sparkle" size={16} /> Re-rank my feed
          </button>
          <button className="btn btn-ghost" onClick={onReset}>
            Reset personalization
          </button>
        </div>
        <p className="fine-print">
          Resetting clears your likes and follows — saves and your recipe box are kept. In production, this controls
          feed ranking only; it never changes what other people see.
        </p>
      </div>
    </Sheet>
  );
}
