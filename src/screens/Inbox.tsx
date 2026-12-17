import { useEffect, useState } from "react";
import { creators, currentUserId } from "../data";
import { fetchFollowers, relativeTime, type FollowUser } from "../lib/content";
import { useNotifications, type AppNotification } from "../lib/notifications";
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

/**
 * Signed in for real? Then followers come from the follows table and the
 * prototype's cast never appears. Signed out keeps the demo inbox.
 */
function useFollowers(): { live: boolean; followers: FollowUser[] | null } {
  const { authConfigured, signedIn, userId } = useStore();
  const live = authConfigured && signedIn && Boolean(userId);
  const [followers, setFollowers] = useState<FollowUser[] | null>(null);

  useEffect(() => {
    if (!live || !userId) {
      setFollowers(null);
      return;
    }
    let active = true;
    void fetchFollowers(userId).then(({ users }) => {
      if (active) setFollowers(users);
    });
    return () => {
      active = false;
    };
  }, [live, userId]);

  return { live, followers };
}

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
    detail: "“the ube ratio is perfect, saving this”",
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

export default function Inbox() {
  const { profile, toast } = useStore();
  const { live, followers } = useFollowers();
  const { notifications, unread } = useNotifications();
  const [ageOpen, setAgeOpen] = useState(false);
  // Real posts are their author's data, so a live account needs no follower gate.
  const analyticsUnlocked = live || profile.followers >= 100;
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
              {live
                ? followers === null
                  ? "Loading your followers…"
                  : unread > 0
                    ? `${unread} new`
                    : notifications.length > 0
                      ? `${notifications.length} updates`
                      : followers.length === 0
                        ? "No activity yet"
                        : `${followers.length} ${followers.length === 1 ? "follower" : "followers"}`
                : `${activityFeed.length} updates · ${newFollowerHandles.length} new followers`}
            </span>
          </span>
          {live ? (
            followers && followers.length > 0 ? (
              <span className="activity-card-avatars">
                {followers.slice(0, 3).map((f) => (
                  <Avatar key={f.id} name={f.name} color={f.color} size={24} src={f.avatarUrl} />
                ))}
              </span>
            ) : null
          ) : (
            <span className="activity-card-avatars">
              {newFollowerHandles.slice(0, 3).map((h) => {
                const p = peopleByHandle.get(h)!;
                return <Avatar key={h} name={p.name} color={p.color} size={24} />;
              })}
            </span>
          )}
          <Icon name="chevron" size={16} />
        </button>

        
        <div className="section-title tight inbox-tools-title">
          <h2>Creator tools</h2>
        </div>
        <section className="inbox-tools">
          <button
            className={`tool-card${analyticsUnlocked ? "" : " locked"}`}
            onClick={() => {
              if (analyticsUnlocked) navigate("analytics");
              else toast("Unlocks at 100 followers");
            }}
          >
            <span className="tool-icon">
              <Icon name="chart" size={20} />
            </span>
            <span className="tool-body">
              <strong>Analytics</strong>
              <span className="muted small">
                {analyticsUnlocked
                  ? live
                    ? "Views, likes, saves and comments"
                    : `Views, saves and profile visits · ${formatCount(profile.followers)} followers`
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
          Analytics is private. Monetization needs 1,000 followers, an 18+ check and a payout account.
        </p>
      </div>

      <AgeVerifySheet open={ageOpen} onClose={() => setAgeOpen(false)} />
    </div>
  );
}

export function ActivityScreen() {
  const { following, toggleFollow, toast, prefs } = useStore();
  const { live, followers } = useFollowers();
  const {
    notifications: notes,
    loading: notesLoading,
    unread: notesUnread,
    markAllRead,
  } = useNotifications();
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

  // Each switch in Settings hides its kind here. Likes and saves share one.
  const visibleNotes = notes.filter((n) => {
    if (n.kind === "follow") return prefs.notifications.followers;
    if (n.kind === "comment") return prefs.notifications.replies;
    return prefs.notifications.likes;
  });

  useEffect(() => {
    if (live && notesUnread > 0) void markAllRead();
    // markAllRead is guarded by the unread count it closes over.
  }, [live, notesUnread]); // eslint-disable-line react-hooks/exhaustive-deps

  const noteAction = (n: AppNotification) =>
    n.kind === "follow"
      ? "started following you"
      : n.kind === "comment"
        ? "commented"
        : n.kind === "like"
          ? "liked your post"
          : "saved your post";

  const openNote = (n: AppNotification) => {
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(n.actorId)) {
      navigate(`creator/${n.actorId}`);
    } else {
      toast(`@${n.actorHandle}`);
    }
  };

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
          live ? undefined : (
            <button
              className={`icon-btn filter-btn${filterCount ? " on" : ""}`}
              onClick={() => setFilterOpen(true)}
              aria-label="Filter activity"
            >
              <Icon name="filter" size={20} />
              {filterCount > 0 && <span className="filter-count">{filterCount}</span>}
            </button>
          )
        }
      />

      <div className="inbox-body">
        <div className="section-title tight">
          <h2>New followers</h2>
        </div>
        {live ? (
          followers === null ? (
            <p className="muted small">Loading your followers…</p>
          ) : followers.length === 0 ? (
            <EmptyState
              icon="users"
              title="No followers yet"
              body="When someone follows you, they show up here so you can follow back."
            />
          ) : (
            <div className="new-followers">
              {followers.map((f) => (
                <div className="follower-card" key={f.id}>
                  <button className="follower-id" onClick={() => toast(`@${f.handle}`)}>
                    <Avatar name={f.name} color={f.color} size={48} ring src={f.avatarUrl} />
                    <span className="follower-name">@{f.handle}</span>
                  </button>
                  <button
                    className={`follow-btn small${following[f.id] ? " following" : ""}`}
                    onClick={() => {
                      toggleFollow(f.id);
                      toast(following[f.id] ? `Unfollowed @${f.handle}` : `Followed @${f.handle}`);
                    }}
                  >
                    {following[f.id] ? "Following" : "Follow back"}
                  </button>
                </div>
              ))}
            </div>
          )
        ) : (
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
        )}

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
        {live ? (
          notesLoading ? (
            <p className="muted small">Loading activity…</p>
          ) : visibleNotes.length === 0 ? (
            <EmptyState
              icon="heart"
              title="No activity yet"
              body="Likes, comments and follows."
            />
          ) : (
            <div className="activity-list">
              {visibleNotes.map((n) => (
                <button key={n.id} className="activity" onClick={() => openNote(n)}>
                  <Avatar
                    name={n.actorName}
                    color={n.actorColor}
                    size={40}
                    src={n.actorAvatar}
                    kind={n.actorAvatarKind}
                  />
                  <span className="activity-body">
                    <span>
                      <strong>@{n.actorHandle}</strong> {noteAction(n)}
                    </span>
                    {(n.kind === "comment" ? n.body : n.postCaption) && (
                      <span className="muted small">
                        {n.kind === "comment" ? `“${n.body}”` : n.postCaption}
                      </span>
                    )}
                    <span className="activity-time">{relativeTime(n.createdAt)}</span>
                  </span>
                  {n.postPoster && <img src={n.postPoster} alt="" className="activity-thumb" />}
                </button>
              ))}
            </div>
          )
        ) : (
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
        )}
        {!live && items.length === 0 && (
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

export function AgeVerifySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { verifyAge, toast, profile } = useStore();
  const [dob, setDob] = useState("");
  const today = new Date().toISOString().slice(0, 10);

  const submit = () => {
    const result = verifyAge(dob);
    if (result.ok) {
      toast("Age verified, monetization unlocked");
      onClose();
    } else {
      toast(result.reason ?? "Could not verify that date");
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Verify your age">
      <div className="age-verify">
        <p className="muted small">You must be 18 or older. Payouts may need an ID. TABLE does not store IDs.</p>
        <label className="field">
          <span>Date of birth</span>
          <input type="date" value={dob} max={today} min="1900-01-01" onChange={(e) => setDob(e.target.value)} />
        </label>
        {profile.birthYear && (
          <p className="fine-print">On file: born {profile.birthYear}.</p>
        )}
        <button className="btn btn-primary btn-block" disabled={!dob} onClick={submit}>
          Verify age
        </button>
      </div>
    </Sheet>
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
        subtitle="Earn from your videos."
        onBack={() => navigate("inbox")}
      />
      <div className="inbox-body">
        <div className={`mono-hero${eligible ? " on" : ""}`}>
          <span className="eyebrow">{eligible ? "Active" : "Locked"}</span>
          <h2>{eligible ? "Your videos are earning" : "Reach 1,000 followers to turn this on"}</h2>
          <p className="muted small">
            {eligible ? "Paid from qualified views and viewer gifts." : "TABLE pays for views and gifts. No brand deals."}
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
                {profile.ageVerified ? "Verified" : "Required for payouts"}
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
              <span className="muted small">Good standing</span>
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
                <strong>-</strong>
              </div>
              <p className="fine-print">
                Only original videos over one minute count. Reposts and undisclosed sponsored content do not.
              </p>
            </section>

            <button className="btn btn-primary btn-block" onClick={() => toast("Payout setup opened")}>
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
              {followersOk ? "Verify your age to activate monetization." : "Needs 1,000 followers and an 18+ check."}
            </p>
            {followersOk && (
              <button className="btn btn-primary btn-sm" onClick={() => setAgeOpen(true)}>
                Verify my age
              </button>
            )}
          </div>
        )}

        <p className="fine-print">
          Payouts need a payments account and a tax form. TABLE does not store IDs.
        </p>
      </div>

      <AgeVerifySheet open={ageOpen} onClose={() => setAgeOpen(false)} />
    </div>
  );
}
