import { useState } from "react";
import { creators, currentUserId } from "../data";
import { navigate } from "../router";
import { useStore } from "../store";
import { Avatar, Chip, EmptyState, Icon, ScreenHeader, Sheet, Verified } from "../ui";
import { formatCount } from "../utils";

type InboxAccount = {
  id: string;
  name: string;
  handle: string;
  color: string;
  followers: number;
  verified?: boolean;
};

const smallAccounts: InboxAccount[] = [
  { id: "i-ben", name: "Ben Choi", handle: "bodega.ben", color: "#4A6B7F", followers: 2400 },
  { id: "i-rosa", name: "Rosa Medina", handle: "rosas.kitchen", color: "#8A5A2B", followers: 8600 },
  { id: "i-mimi", name: "Mimi's Kitchen", handle: "mimis.kitchen", color: "#7B5AA6", followers: 14600, verified: true },
  { id: "i-jules", name: "Jules Tan", handle: "jules.cooks", color: "#2F7A6B", followers: 3200 },
];

const inboxPeople: InboxAccount[] = [
  ...creators
    .filter((c) => c.id !== currentUserId)
    .map((c) => ({
      id: c.id,
      name: c.name,
      handle: c.handle,
      color: c.color,
      followers: c.followers,
      verified: c.verified,
    })),
  ...smallAccounts,
];

const peopleByHandle = new Map(inboxPeople.map((p) => [p.handle, p]));

const activityFeed: {
  id: string;
  handle: string;
  action: string;
  detail: string;
  poster?: string;
  time: string;
}[] = [
  {
    id: "a1",
    handle: "maya.eats",
    action: "liked your comment",
    detail: "“Double fry or don't bother.”",
    poster: "/media/kfc.jpg",
    time: "2m",
  },
  {
    id: "a2",
    handle: "bodega.ben",
    action: "commented on your video",
    detail: "“the ube ratio is perfect — saving this”",
    poster: "/media/ube.jpg",
    time: "14m",
  },
  {
    id: "a3",
    handle: "tia.lola",
    action: "liked your video",
    detail: "Ube coconut pancakes",
    poster: "/media/ube.jpg",
    time: "26m",
  },
  {
    id: "a4",
    handle: "rosas.kitchen",
    action: "liked the same video as you",
    detail: "Birria consommé, weeknight version",
    poster: "/media/birria.jpg",
    time: "1h",
  },
  {
    id: "a5",
    handle: "mimis.kitchen",
    action: "reposted the same video as you",
    detail: "Knife skills, 60 seconds at a time",
    poster: "/media/knife.jpg",
    time: "2h",
  },
  {
    id: "a6",
    handle: "knifework.tom",
    action: "started following you",
    detail: "Knife skills, 60 seconds at a time",
    time: "3h",
  },
  {
    id: "a7",
    handle: "chef.andre",
    action: "replied to your comment",
    detail: "“Six cheeses is the minimum, not the maximum.”",
    poster: "/media/soulfood.jpg",
    time: "5h",
  },
  {
    id: "a8",
    handle: "nina.finds",
    action: "saved your spot",
    detail: "El Pastorcito at 9pm",
    poster: "/media/truck.jpg",
    time: "1d",
  },
  {
    id: "a9",
    handle: "jules.cooks",
    action: "started following you",
    detail: "Chili oil, attempt 2",
    time: "1d",
  },
];

const newFollowerHandles = ["bodega.ben", "rosas.kitchen", "mimis.kitchen", "jules.cooks"];

const requestHandles = ["bodega.ben", "rosas.kitchen", "jules.cooks"];

const requestNotes: Record<string, string> = {
  "bodega.ben": "saw your ube video — is the halaya homemade?",
  "rosas.kitchen": "we're two blocks apart, collab?",
  "jules.cooks": "sent you a knife sharpening clip",
};

const threads = [
  { id: "t-maya", handle: "maya.eats", last: "wait, the gochujang ratio?", time: "2m", unread: 2 },
  { id: "t-tom", handle: "knifework.tom", last: "Sent you a sharpening video", time: "1h", unread: 1 },
  { id: "t-kayla", handle: "kayla.bakes", last: "those ube pancakes!!", time: "1d", unread: 0 },
  { id: "t-nina", handle: "nina.finds", last: "truck moved to 5th ave, still cash only", time: "3d", unread: 0 },
];

const threadMessages: Record<string, { from: "them" | "me"; text: string; time: string }[]> = {
  "t-maya": [
    { from: "them", text: "ok the gochujang chicken — did you double fry?", time: "9:41" },
    { from: "me", text: "yes! 165 then 190. the vodka batter is unreal", time: "9:42" },
    { from: "them", text: "wait, the gochujang ratio?", time: "2m" },
  ],
  "t-tom": [
    { from: "them", text: "Sent you a sharpening video", time: "1h" },
    { from: "me", text: "watching now", time: "58m" },
  ],
  "t-kayla": [
    { from: "them", text: "those ube pancakes!!", time: "1d" },
    { from: "me", text: "halaya from Lola's, game changer", time: "1d" },
  ],
  "t-nina": [{ from: "them", text: "truck moved to 5th ave, still cash only", time: "3d" }],
};

const analyticsPosts = [
  { poster: "/media/birria.jpg", label: "Birria test #3", views: 128400 },
  { poster: "/media/tlayuda.jpg", label: "Comal night", views: 86400 },
  { poster: "/media/noodles.jpg", label: "Chili oil, attempt 2", views: 54300 },
];

export default function Inbox() {
  const { profile, toast } = useStore();
  const [ageOpen, setAgeOpen] = useState(false);
  const analyticsUnlocked = profile.followers >= 100;
  const followersOk = profile.followers >= 1000;
  const monetizationUnlocked = followersOk && profile.ageVerified;

  return (
    <div className="screen inbox-screen">
      <ScreenHeader title="Inbox" />

      <div className="inbox-body">
        <button className="inbox-activity-card" onClick={() => navigate("activity")}>
          <span className="activity-card-icon">
            <Icon name="heart" size={18} filled />
          </span>
          <span className="tool-body">
            <strong>Activity &amp; new followers</strong>
            <span className="muted small">
              {activityFeed.length} updates · {newFollowerHandles.length} new followers
            </span>
          </span>
          <span className="activity-card-avatars">
            {newFollowerHandles.slice(0, 3).map((h) => {
              const p = peopleByHandle.get(h)!;
              return <Avatar key={h} name={p.name} color={p.color} size={24} />;
            })}
          </span>
          <Icon name="chevron" size={16} />
        </button>

        <section className="inbox-messages">
          <div className="section-title tight">
            <h2>Messages</h2>
          </div>
          <button className="request-row" onClick={() => navigate("requests")}>
            <span className="request-icon">
              <Icon name="users" size={18} />
            </span>
            <span className="tool-body">
              <strong>Message requests</strong>
              <span className="muted small">From people you don't follow back</span>
            </span>
            <span className="count-badge">{requestHandles.length}</span>
            <Icon name="chevron" size={16} />
          </button>
          <div className="dm-list">
            {threads.map((t) => {
              const p = peopleByHandle.get(t.handle)!;
              return (
                <button key={t.id} className="dm-row" onClick={() => navigate(`thread/${t.id}`)}>
                  <Avatar name={p.name} color={p.color} size={46} />
                  <span className="dm-body">
                    <span className="dm-top">
                      <strong>{p.name}</strong>
                      <span className="dm-time">{t.time}</span>
                    </span>
                    <span className={`dm-last${t.unread ? " unread" : ""}`}>{t.last}</span>
                  </span>
                  {t.unread > 0 && <span className="unread-badge">{t.unread}</span>}
                </button>
              );
            })}
          </div>
        </section>

        <div className="section-title tight inbox-tools-title">
          <h2>Creator tools</h2>
        </div>
        <section className="inbox-tools">
          <button
            className={`tool-card${analyticsUnlocked ? "" : " locked"}`}
            onClick={() => {
              if (analyticsUnlocked) navigate("analytics");
              else toast("Analytics unlocks at 100 followers — keep posting");
            }}
          >
            <span className="tool-icon">
              <Icon name="chart" size={20} />
            </span>
            <span className="tool-body">
              <strong>Analytics</strong>
              <span className="muted small">
                {analyticsUnlocked
                  ? `Views, saves and profile visits · ${formatCount(profile.followers)} followers`
                  : "Unlocks at 100 followers"}
              </span>
              {!analyticsUnlocked && (
                <span className="progress-mini">
                  <i style={{ width: `${Math.min(100, (profile.followers / 100) * 100)}%` }} />
                </span>
              )}
            </span>
            {analyticsUnlocked ? (
              <Icon name="chevron" size={16} />
            ) : (
              <span className="tool-lock">
                <Icon name="lock" size={12} /> 100
              </span>
            )}
          </button>

          <button
            className={`tool-card${monetizationUnlocked ? " unlocked" : " locked"}`}
            onClick={() => {
              if (monetizationUnlocked) navigate("monetization");
              else if (!followersOk) toast("Monetization unlocks at 1,000 followers");
              else setAgeOpen(true);
            }}
          >
            <span className="tool-icon money">
              <Icon name="dollar" size={20} />
            </span>
            <span className="tool-body">
              <strong>Monetization</strong>
              <span className="muted small">
                {monetizationUnlocked
                  ? "On · $128.40 this month"
                  : !followersOk
                    ? `${formatCount(profile.followers)} of 1,000 followers`
                    : "Verify your age to turn it on"}
              </span>
              {!followersOk ? (
                <span className="progress-mini">
                  <i style={{ width: `${Math.min(100, (profile.followers / 1000) * 100)}%` }} />
                </span>
              ) : !profile.ageVerified ? (
                <span className="verify-chip">18+ check needed</span>
              ) : null}
            </span>
            {monetizationUnlocked ? (
              <Icon name="chevron" size={16} />
            ) : followersOk && !profile.ageVerified ? (
              <span className="tool-lock action">Verify</span>
            ) : (
              <span className="tool-lock">
                <Icon name="lock" size={12} /> 1K
              </span>
            )}
          </button>
        </section>


        <p className="fine-print">
          Analytics is visible only to you. Monetization requires 1,000 followers and an 18+ check — no brand
          marketplace, and no payout until you connect an account.
        </p>
      </div>

      <AgeVerifySheet open={ageOpen} onClose={() => setAgeOpen(false)} />
    </div>
  );
}

export function ActivityScreen() {
  const { following, toggleFollow, toast } = useStore();
  const [filterOpen, setFilterOpen] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [bigOnly, setBigOnly] = useState(false);
  const filterCount = Number(verifiedOnly) + Number(bigOnly);

  const items = activityFeed.filter((a) => {
    const p = peopleByHandle.get(a.handle);
    if (!p) return false;
    if (verifiedOnly && !p.verified) return false;
    if (bigOnly && p.followers < 10000) return false;
    return true;
  });

  const openProfile = (p: InboxAccount) => {
    if (p.id.startsWith("c-")) navigate(`creator/${p.id}`);
    else toast(`@${p.handle} · ${formatCount(p.followers)} followers`);
  };

  const clearFilters = () => {
    setVerifiedOnly(false);
    setBigOnly(false);
  };

  return (
    <div className="screen activity-screen">
      <ScreenHeader
        title="Activity & new followers"
        onBack={() => navigate("inbox")}
        right={
          <button
            className={`icon-btn filter-btn${filterCount ? " on" : ""}`}
            onClick={() => setFilterOpen(true)}
            aria-label="Filter activity"
          >
            <Icon name="filter" size={20} />
            {filterCount > 0 && <span className="filter-count">{filterCount}</span>}
          </button>
        }
      />

      <div className="inbox-body">
        <div className="section-title tight">
          <h2>New followers</h2>
        </div>
        <div className="new-followers">
          {newFollowerHandles.map((h) => {
            const p = peopleByHandle.get(h)!;
            return (
              <div className="follower-card" key={h}>
                <button className="follower-id" onClick={() => openProfile(p)}>
                  <Avatar name={p.name} color={p.color} size={48} ring />
                  <span className="follower-name">@{p.handle}</span>
                </button>
                <button
                  className={`follow-btn small${following[p.id] ? " following" : ""}`}
                  onClick={() => {
                    toggleFollow(p.id);
                    toast(following[p.id] ? `Unfollowed @${p.handle}` : `Followed @${p.handle}`);
                  }}
                >
                  {following[p.id] ? "Following" : "Follow back"}
                </button>
              </div>
            );
          })}
        </div>

        <div className="section-title activity-heading">
          <h2>Activity</h2>
          {filterCount > 0 && (
            <button className="text-btn" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
        {filterCount > 0 && (
          <div className="chip-row active-filters">
            {verifiedOnly && (
              <Chip tone="muted" onClick={() => setVerifiedOnly(false)}>
                <Icon name="verified" size={12} /> Verified accounts
              </Chip>
            )}
            {bigOnly && (
              <Chip tone="muted" onClick={() => setBigOnly(false)}>
                <Icon name="users" size={12} /> 10k+ followers
              </Chip>
            )}
          </div>
        )}
        <div className="activity-list">
          {items.map((a) => {
            const p = peopleByHandle.get(a.handle)!;
            return (
              <button key={a.id} className="activity" onClick={() => openProfile(p)}>
                <Avatar name={p.name} color={p.color} size={40} />
                <span className="activity-body">
                  <span>
                    <strong>@{p.handle}</strong> {p.verified && <Verified size={11} />} {a.action}
                  </span>
                  <span className="muted small">{a.detail}</span>
                  <span className="activity-time">{a.time}</span>
                </span>
                {a.poster && <img src={a.poster} alt="" className="activity-thumb" />}
              </button>
            );
          })}
        </div>
        {items.length === 0 && (
          <EmptyState
            icon="filter"
            title="No activity matches"
            body="Clear a filter to see the rest of your activity."
            action={
              <button className="btn btn-primary" onClick={clearFilters}>
                Clear filters
              </button>
            }
          />
        )}
      </div>

      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filter activity">
        <div className="filter-sheet">
          <button
            className={`filter-option${verifiedOnly ? " on" : ""}`}
            onClick={() => setVerifiedOnly((v) => !v)}
            aria-pressed={verifiedOnly}
          >
            <span className="filter-check">{verifiedOnly && <Icon name="check" size={13} />}</span>
            <span>
              <strong>Verified accounts</strong>
            </span>
          </button>
          <button
            className={`filter-option${bigOnly ? " on" : ""}`}
            onClick={() => setBigOnly((v) => !v)}
            aria-pressed={bigOnly}
          >
            <span className="filter-check">{bigOnly && <Icon name="check" size={13} />}</span>
            <span>
              <strong>From accounts with 10k+ followers</strong>
            </span>
          </button>
          <button className="btn btn-primary btn-block" onClick={() => setFilterOpen(false)}>
            Show {items.length} updates
          </button>
        </div>
      </Sheet>
    </div>
  );
}

export function MessageRequests() {
  const { toast } = useStore();
  const [pending, setPending] = useState<string[]>(requestHandles);

  const resolve = (handle: string, accepted: boolean) => {
    setPending((prev) => prev.filter((h) => h !== handle));
    toast(accepted ? "Request accepted — moved to Messages" : "Request declined");
  };

  return (
    <div className="screen requests-screen">
      <ScreenHeader title="Message requests" onBack={() => navigate("inbox")} />
      <div className="inbox-body">
        <p className="muted small requests-note">
          People you don't follow back can send one request. Accepting moves them to Messages.
        </p>
        {pending.length === 0 ? (
          <EmptyState
            icon="send"
            title="No requests"
            body="New requests from people you don't follow back show up here."
            action={
              <button className="btn btn-primary" onClick={() => navigate("inbox")}>
                Back to Inbox
              </button>
            }
          />
        ) : (
          pending.map((h) => {
            const p = peopleByHandle.get(h)!;
            return (
              <div className="request-card" key={h}>
                <Avatar name={p.name} color={p.color} size={46} />
                <div className="request-card-body">
                  <span>
                    @{p.handle} {p.verified && <Verified size={12} />}
                  </span>
                  <span className="muted small">
                    {p.name} · {formatCount(p.followers)} followers
                  </span>
                  <span className="request-note">“{requestNotes[h]}”</span>
                  <div className="request-card-actions">
                    <button className="btn btn-ghost btn-sm" onClick={() => resolve(h, false)}>
                      Decline
                    </button>
                    <button className="btn btn-primary btn-sm" onClick={() => resolve(h, true)}>
                      Accept
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function ThreadScreen({ id }: { id: string }) {
  const thread = threads.find((t) => t.id === id) ?? threads[0];
  const person = peopleByHandle.get(thread.handle)!;
  const [messages, setMessages] = useState(() => threadMessages[thread.id] ?? []);
  const [draft, setDraft] = useState("");

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setMessages((prev) => [...prev, { from: "me", text, time: "now" }]);
    setDraft("");
  };

  return (
    <div className="screen thread-screen">
      <ScreenHeader title={person.name} subtitle={`@${person.handle}`} onBack={() => navigate("inbox")} />
      <div className="thread">
        <div className="thread-body">
          {messages.map((m, i) => (
            <div key={`${m.time}-${i}`} className={`bubble-row ${m.from}`}>
              <div className={`bubble ${m.from}`}>
                {m.text}
                <span>{m.time}</span>
              </div>
            </div>
          ))}
        </div>
        <form
          className="thread-composer"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message"
            aria-label={`Message @${person.handle}`}
          />
          <button className="send-btn" type="submit" disabled={!draft.trim()} aria-label="Send">
            <Icon name="send" size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}

export function AgeVerifySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { verifyAge, toast, profile } = useStore();
  const [dob, setDob] = useState("");
  const today = new Date().toISOString().slice(0, 10);

  const submit = () => {
    const result = verifyAge(dob);
    if (result.ok) {
      toast("Age verified — monetization unlocked");
      onClose();
    } else {
      toast(result.reason ?? "Could not verify that date");
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Verify your age">
      <div className="age-verify">
        <p className="muted small">
          Monetization is only available to people 18 and older. We check your date of birth now; payouts may require
          an ID check later. TABLE never stores your ID documents.
        </p>
        <label className="field">
          <span>Date of birth</span>
          <input type="date" value={dob} max={today} min="1900-01-01" onChange={(e) => setDob(e.target.value)} />
        </label>
        {profile.birthYear && (
          <p className="fine-print">Currently on file: born {profile.birthYear}. Verifying again replaces it.</p>
        )}
        <button className="btn btn-primary btn-block" disabled={!dob} onClick={submit}>
          Verify age
        </button>
      </div>
    </Sheet>
  );
}

export function AnalyticsScreen() {
  const { profile } = useStore();
  const unlocked = profile.followers >= 100;

  if (!unlocked) {
    return (
      <div className="screen">
        <ScreenHeader title="Analytics" subtitle="Private to you" onBack={() => navigate("inbox")} />
        <EmptyState
          icon="lock"
          title="Analytics unlocks at 100 followers"
          body={`You have ${profile.followers} followers. Once you reach 100, your views, saves and profile visits show up here.`}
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
        subtitle={`Private to you · ${formatCount(profile.followers)} followers`}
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
            {[
              { d: "M", v: 42 },
              { d: "T", v: 58 },
              { d: "W", v: 36 },
              { d: "T", v: 74 },
              { d: "F", v: 63 },
              { d: "S", v: 96 },
              { d: "S", v: 68 },
            ].map((b, i) => (
              <div className="bar" key={i}>
                <span style={{ height: `${b.v}%` }} />
                <small>{b.d}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Top videos</h3>
            <span className="muted small">Last 7 days</span>
          </div>
          {analyticsPosts.map((p, i) => (
            <div className="top-video" key={p.label}>
              <span className="rank-badge">{i + 1}</span>
              <img src={p.poster} alt="" />
              <div className="top-video-body">
                <strong>{p.label}</strong>
                <span className="muted small">
                  {formatCount(p.views)} views · {formatCount(Math.round(p.views * 0.09))} saves
                </span>
                <span className="muted small">{formatCount(Math.round(p.views * 0.12))} profile visits</span>
              </div>
              <span className="muted small">{i === 0 ? "4.9%" : i === 1 ? "3.2%" : "2.1%"} save rate</span>
            </div>
          ))}
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Who's watching</h3>
            <span className="muted small">Top cities</span>
          </div>
          <div className="earn-row">
            <span>Brooklyn, NY</span>
            <strong>38%</strong>
          </div>
          <div className="earn-row">
            <span>Queens, NY</span>
            <strong>21%</strong>
          </div>
          <div className="earn-row">
            <span>Los Angeles, CA</span>
            <strong>12%</strong>
          </div>
          <p className="fine-print">
            City-level only. We never reveal who watched your video, and viewer identities are not exposed in analytics.
          </p>
        </section>
      </div>
    </div>
  );
}

export function MonetizationScreen() {
  const { profile, toast } = useStore();
  const [ageOpen, setAgeOpen] = useState(false);
  const followersOk = profile.followers >= 1000;
  const eligible = followersOk && profile.ageVerified;

  return (
    <div className="screen monetization-screen">
      <ScreenHeader
        title="Monetization"
        subtitle="Earn from your videos — no brand deals required."
        onBack={() => navigate("inbox")}
      />
      <div className="inbox-body">
        <div className={`mono-hero${eligible ? " on" : ""}`}>
          <span className="eyebrow">{eligible ? "Active" : "Locked"}</span>
          <h2>{eligible ? "Your videos are earning" : "Reach 1,000 followers to turn this on"}</h2>
          <p className="muted small">
            {eligible
              ? "Rewards are calculated from qualified views on original videos, plus gifts from viewers."
              : "TABLE pays creators directly for qualified views and gifts. We don't run a brand marketplace inside the app."}
          </p>
          {eligible && (
            <div className="mono-total">
              <strong>$128.40</strong>
              <span>this month</span>
            </div>
          )}
        </div>

        <section className="card">
          <div className="card-head">
            <h3>Eligibility</h3>
            <span className="muted small">Checked live</span>
          </div>
          <div className={`check-item${followersOk ? " done" : ""}`}>
            <span className="check-dot">{followersOk ? <Icon name="check" size={12} /> : null}</span>
            <div>
              <strong>1,000 followers</strong>
              <span className="muted small">
                You have {formatCount(profile.followers)} · {followersOk ? "requirement met" : "keep posting"}
              </span>
            </div>
          </div>
          <div className={`check-item${profile.ageVerified ? " done" : ""}`}>
            <span className="check-dot">{profile.ageVerified ? <Icon name="check" size={12} /> : null}</span>
            <div>
              <strong>18+ age verification</strong>
              <span className="muted small">
                {profile.ageVerified ? "Verified · you can receive payouts" : "Required before any earnings are paid"}
              </span>
            </div>
            {!profile.ageVerified && (
              <button className="btn btn-ghost btn-sm" onClick={() => setAgeOpen(true)}>
                Verify
              </button>
            )}
          </div>
          <div className="check-item">
            <span className="check-dot">
              <Icon name="check" size={12} />
            </span>
            <div>
              <strong>Community guidelines</strong>
              <span className="muted small">Good standing · no active violations</span>
            </div>
          </div>
        </section>

        {eligible ? (
          <>
            <div className="mono-stats">
              <div>
                <span>Qualified views</span>
                <strong>182.4K</strong>
              </div>
              <div>
                <span>Gifts</span>
                <strong>$24.10</strong>
              </div>
              <div>
                <span>Next payout</span>
                <strong>Dec 1</strong>
              </div>
            </div>

            <section className="card">
              <div className="card-head">
                <h3>How you earn</h3>
              </div>
              <div className="earn-row">
                <span>Creator rewards (views)</span>
                <strong>$104.30</strong>
              </div>
              <div className="earn-row">
                <span>Viewer gifts</span>
                <strong>$24.10</strong>
              </div>
              <div className="earn-row">
                <span>Platform fee</span>
                <strong>—</strong>
              </div>
              <p className="fine-print">
                Rewards count qualified views on original videos longer than one minute. Reposted or undisclosed
                sponsored content does not qualify.
              </p>
            </section>

            <button className="btn btn-primary btn-block" onClick={() => toast("Payout setup opened — Stripe handles identity")}>
              <Icon name="dollar" size={17} /> Set up payouts
            </button>
            <button className="btn btn-ghost btn-block" onClick={() => toast("Earnings history opened")}>
              Earnings history
            </button>
          </>
        ) : (
          <div className="mono-locked">
            <Icon name="lock" size={20} />
            <p className="muted small">
              {followersOk
                ? "You've got the followers. Verify your age to activate monetization."
                : "Keep posting — monetization activates automatically once you pass 1,000 followers and verify your age."}
            </p>
            {followersOk && (
              <button className="btn btn-primary btn-sm" onClick={() => setAgeOpen(true)}>
                Verify my age
              </button>
            )}
          </div>
        )}

        <p className="fine-print">
          Payouts require an account with our payments partner and a tax form. TABLE never stores your ID documents,
          and viewers never see your earnings.
        </p>
      </div>

      <AgeVerifySheet open={ageOpen} onClose={() => setAgeOpen(false)} />
    </div>
  );
}
