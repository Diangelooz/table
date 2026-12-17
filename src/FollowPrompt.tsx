import { useEffect, useState } from "react";
import { useStore } from "./store";
import { suggestCooks } from "./suggestCooks";
import { Avatar, Sheet } from "./ui";

const SEEN_KEY = "table:follow-prompt";

/**
 * One time nudge after sign up. A feed with no follows feels dead, so this asks
 * for three cooks and then stays out of the way.
 */
export function FollowPrompt() {
  const { following, toggleFollow, blocked, muted, signedIn, authConfigured, toast } = useStore();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(SEEN_KEY) === "1";
    } catch {
      return true;
    }
  });
  const followingCount = Object.values(following).filter(Boolean).length;

  useEffect(() => {
    if (!authConfigured || !signedIn || seen || followingCount > 0) return;
    const timer = window.setTimeout(() => setOpen(true), 900);
    return () => window.clearTimeout(timer);
  }, [authConfigured, signedIn, seen, followingCount]);

  const close = () => {
    setOpen(false);
    setSeen(true);
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // A blocked store only means the prompt can come back.
    }
  };

  const [picks] = useState(() => suggestCooks(following, blocked, muted));

  return (
    <Sheet open={open} onClose={close} title="Follow 3 cooks">
      <div className="follow-prompt">
        <p className="muted small">Your feed starts with the cooks you follow.</p>
        <div className="follow-suggest">
          {picks.map((c) => (
            <div className="follow-suggest-row" key={c.id}>
              <Avatar name={c.name} color={c.color} size={40} />
              <div>
                <strong>{c.name}</strong>
                <span className="muted small">@{c.handle}</span>
              </div>
              <button
                className={`btn btn-sm ${following[c.id] ? "btn-ghost" : "btn-primary"}`}
                onClick={() => {
                  toggleFollow(c.id);
                  toast(following[c.id] ? `Unfollowed @${c.handle}` : `Following @${c.handle}`);
                }}
              >
                {following[c.id] ? "Following" : "Follow"}
              </button>
            </div>
          ))}
        </div>
        <button className="btn btn-ghost btn-block" onClick={close}>
          Done
        </button>
      </div>
    </Sheet>
  );
}
