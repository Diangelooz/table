import { useEffect, useState } from "react";
import {
  fetchAuthorPostStats,
  fetchAuthorStats,
  fetchAuthorViewDays,
  fetchAuthorWatch,
  fetchWatchByPost,
  type AuthorPostStats,
  type PostStats,
  type ViewDay,
} from "../lib/analytics";
import { navigate } from "../router";
import { useStore } from "../store";
import { Chip, EmptyState, ScreenHeader } from "../ui";
import { formatCount } from "../utils";

type Range = "7" | "30" | "all";

const RANGE_DAYS: Record<Range, number> = { "7": 7, "30": 30, all: 0 };
const RANGE_LABEL: Record<Range, string> = { "7": "Last 7 days", "30": "30 days", all: "All time" };

const demoPosts = [
  { poster: "/media/birria.jpg", label: "Birria test #3", views: 128400 },
  { poster: "/media/tlayuda.jpg", label: "Comal night", views: 86400 },
  { poster: "/media/noodles.jpg", label: "Chili oil, attempt 2", views: 54300 },
];

function dayName(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "narrow" });
}

function EmptyStats() {
  return { views: 0, likes: 0, saves: 0, shares: 0, comments: 0 } as PostStats;
}

/** Seconds as m:ss. */
function clock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, "0")}`;
}

function WatchLine({
  data,
}: {
  data?: { avgSeconds: number; completion: number };
}) {
  if (!data || data.avgSeconds <= 0) return null;
  return (
    <span className="muted small">
      {clock(data.avgSeconds)} avg · {data.completion}% finished
    </span>
  );
}

export default function AnalyticsScreen() {
  const { authConfigured, signedIn, userId, profile } = useStore();
  const live = authConfigured && signedIn && Boolean(userId);
  const [range, setRange] = useState<Range>("7");
  const [totals, setTotals] = useState<PostStats>(EmptyStats);
  const [posts, setPosts] = useState<AuthorPostStats[] | null>(null);
  const [days, setDays] = useState<ViewDay[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [watch, setWatch] = useState<{
    views: number;
    avgSeconds: number;
    completion: number;
  } | null>(null);
  const [watchByPost, setWatchByPost] = useState<
    Map<string, { avgSeconds: number; completion: number }>
  >(new Map());
  const [watchError, setWatchError] = useState<string | null>(null);
  const [prevWeekViews, setPrevWeekViews] = useState(0);

  useEffect(() => {
    if (!live || !userId) return;
    let active = true;
    setPosts(null);
    setError(null);

    const window = RANGE_DAYS[range];
    void Promise.all([
      fetchAuthorStats(userId, window),
      fetchAuthorPostStats(userId, window, 5),
      fetchAuthorViewDays(userId, 14),
      fetchAuthorWatch(userId),
      fetchWatchByPost(userId),
    ]).then(([stats, top, chart, watchTotals, byPost]) => {
      if (!active) return;
      if (stats.error || top.error) {
        setError(stats.error ?? top.error ?? null);
        setPosts([]);
        return;
      }
      setTotals(stats.stats);
      setPosts(top.posts);

      // The chart shows the last 7 days. The 7 before that give the change.
      const lastWeek = chart.days.slice(-7);
      setDays(lastWeek);
      setPrevWeekViews(chart.days.slice(0, 7).reduce((sum, day) => sum + day.views, 0));

      setWatch({
        views: watchTotals.views,
        avgSeconds: watchTotals.avgSeconds,
        completion: watchTotals.completion,
      });
      setWatchError(watchTotals.error ?? null);
      setWatchByPost(byPost);
    });

    return () => {
      active = false;
    };
  }, [live, userId, range]);

  if (!live) {
    return <DemoAnalytics followers={profile.followers} />;
  }

  const weekViews = days.reduce((sum, day) => sum + day.views, 0);
  let weekNote: string | null = null;
  if (range === "7") {
    if (prevWeekViews === 0 && weekViews === 0) {
      weekNote = "No views in the last two weeks";
    } else if (prevWeekViews === 0) {
      weekNote = "First views this week";
    } else {
      const change = Math.round(((weekViews - prevWeekViews) / prevWeekViews) * 100);
      weekNote = `${change >= 0 ? "+" : ""}${change}% vs last week`;
    }
  }

  return (
    <div className="screen analytics-screen">
      <ScreenHeader
        title="Analytics"
        subtitle={`Private to you · ${RANGE_LABEL[range]}`}
        onBack={() => navigate("inbox")}
      />
      <div className="inbox-body">
        <div className="analytics-range">
          {(["7", "30", "all"] as Range[]).map((key) => (
            <Chip key={key} active={range === key} onClick={() => setRange(key)}>
              {key === "7" ? "Last 7 days" : key === "30" ? "30 days" : "All time"}
            </Chip>
          ))}
        </div>

        {error && (
          <p className="fine-print">
            {error}. Run the 0004_post_events migration, then reload.
          </p>
        )}

        {watchError && <p className="fine-print">{watchError}</p>}

        {posts === null ? (
          <p className="muted small">Loading your numbers…</p>
        ) : posts.length === 0 && !error ? (
          <EmptyState
            icon="chart"
            title="No posts yet"
            body="Post a clip to see views."
            action={
              <button className="btn btn-primary" onClick={() => navigate("create")}>
                Post a clip
              </button>
            }
          />
        ) : (
          <>
            <div className="metric-grid">
              <div className="metric">
                <span>Video views</span>
                <strong>{formatCount(totals.views)}</strong>
                {weekNote && (
                  <span className={`delta${weekNote.startsWith("+") ? " up" : ""}`}>
                    {weekNote}
                  </span>
                )}
              </div>
              <div className="metric">
                <span>Likes</span>
                <strong>{formatCount(totals.likes)}</strong>
              </div>
              <div className="metric">
                <span>Saves</span>
                <strong>{formatCount(totals.saves)}</strong>
              </div>
              <div className="metric">
                <span>Comments</span>
                <strong>{formatCount(totals.comments)}</strong>
              </div>
              <div className="metric">
                <span>Avg watch</span>
                <strong>{watch && watch.views > 0 ? clock(watch.avgSeconds) : "—"}</strong>
                <span className="muted small">
                  {watch && watch.views > 0 ? "per view" : "No watch time yet"}
                </span>
              </div>
              <div className="metric">
                <span>Finished</span>
                <strong>{watch && watch.views > 0 ? `${watch.completion}%` : "—"}</strong>
                <span className="muted small">
                  {watch && watch.views > 0 ? "90% or more" : "No watch time yet"}
                </span>
              </div>
            </div>

            <section className="card chart-card">
              <div className="card-head">
                <h3>Views this week</h3>
                <span className="muted small">{formatCount(days.reduce((sum, d) => sum + d.views, 0))} views</span>
              </div>
              <div className="bar-chart">
                {days.map((entry) => {
                  const peak = Math.max(1, ...days.map((d) => d.views));
                  return (
                    <div className="bar" key={entry.day}>
                      <span
                        style={{
                          height: entry.views === 0 ? "2%" : `${Math.max(6, (entry.views / peak) * 100)}%`,
                        }}
                      />
                      <small>{dayName(entry.day)}</small>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="card">
              <div className="card-head">
                <h3>Top posts</h3>
                <span className="muted small">{RANGE_LABEL[range]}</span>
              </div>
              {posts.map((post, index) => (
                <div className="top-video" key={post.id}>
                  <span className="rank-badge">{index + 1}</span>
                  <img src={post.poster ?? "/media/noodles.jpg"} alt="" />
                  <div className="top-video-body">
                    <strong>{post.caption || "Untitled post"}</strong>
                    <span className="muted small">
                      {formatCount(post.views)} views · {formatCount(post.likes)} likes
                    </span>
                    <span className="muted small">{formatCount(post.saves)} saves</span>
                    <WatchLine data={watchByPost.get(post.id)} />
                  </div>
                </div>
              ))}
              {posts.length > 0 && totals.views === 0 && (
                <p className="fine-print">Views start when someone watches a clip.</p>
              )}
            </section>

            <p className="fine-print">
              Views count once per viewer per clip per day. Watch time fills in after a viewer
              leaves the clip. Likes and saves are private.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

/** Signed-out demo: the seeded numbers and the follower gate. */
function DemoAnalytics({ followers }: { followers: number }) {
  const unlocked = followers >= 100;

  if (!unlocked) {
    return (
      <div className="screen">
        <ScreenHeader title="Analytics" subtitle="Private to you" onBack={() => navigate("inbox")} />
        <EmptyState
          icon="lock"
          title="Analytics unlocks at 100 followers"
          body={`You have ${followers} followers. Once you reach 100, your views, saves and profile visits show up here.`}
          action={
            <button className="btn btn-primary" onClick={() => navigate("feed")}>
              Back to the feed
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="screen analytics-screen">
      <ScreenHeader
        title="Analytics"
        subtitle={`Private to you · ${formatCount(followers)} followers`}
        onBack={() => navigate("inbox")}
      />
      <div className="inbox-body">
        <div className="analytics-range">
          <Chip active>Last 7 days</Chip>
          <Chip>30 days</Chip>
          <Chip>All time</Chip>
        </div>

        <div className="metric-grid">
          <div className="metric">
            <span>Video views</span>
            <strong>1.28M</strong>
            <span className="delta up">+18.4%</span>
          </div>
          <div className="metric">
            <span>Likes</span>
            <strong>96.4K</strong>
            <span className="delta up">+9.1%</span>
          </div>
          <div className="metric">
            <span>Saves</span>
            <strong>84.3K</strong>
            <span className="delta up">+31.2%</span>
          </div>
          <div className="metric">
            <span>Profile visits</span>
            <strong>12.8K</strong>
            <span className="delta up">+4.6%</span>
          </div>
        </div>

        <section className="card chart-card">
          <div className="card-head">
            <h3>Views this week</h3>
            <span className="muted small">Peak: Saturday</span>
          </div>
          <div className="bar-chart">
            {[42, 58, 36, 74, 63, 96, 68].map((value, i) => (
              <div className="bar" key={i}>
                <span style={{ height: `${value}%` }} />
                <small>{["M", "T", "W", "T", "F", "S", "S"][i]}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Top videos</h3>
            <span className="muted small">Last 7 days</span>
          </div>
          {demoPosts.map((post, i) => (
            <div className="top-video" key={post.label}>
              <span className="rank-badge">{i + 1}</span>
              <img src={post.poster} alt="" />
              <div className="top-video-body">
                <strong>{post.label}</strong>
                <span className="muted small">
                  {formatCount(post.views)} views · {formatCount(Math.round(post.views * 0.09))} saves
                </span>
                <span className="muted small">{formatCount(Math.round(post.views * 0.12))} profile visits</span>
              </div>
              <span className="muted small">{i === 0 ? "4.9%" : i === 1 ? "3.2%" : "2.1%"} save rate</span>
            </div>
          ))}
        </section>

        <p className="fine-print">Demo numbers. Sign in and post to see your own.</p>
      </div>
    </div>
  );
}
