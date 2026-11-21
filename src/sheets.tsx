import { useState } from "react";
import { useStore } from "./store";
import { Icon, Sheet } from "./ui";
import type { IconName } from "./ui";

const shareTargets: { icon: IconName; label: string }[] = [
  { icon: "send", label: "Send to a friend" },
  { icon: "users", label: "Post a duet" },
  { icon: "camera", label: "Stitch 5 seconds" },
  { icon: "book", label: "Add to a collection" },
  { icon: "grid", label: "Share to story" },
  { icon: "arrow", label: "Copy link" },
];

export function ShareSheet({
  open,
  onClose,
  title,
  sponsored,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sponsored?: boolean;
}) {
  const { toast } = useStore();
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<string | null>(null);

  const close = () => {
    setReporting(false);
    setReason(null);
    onClose();
  };

  return (
    <Sheet open={open} onClose={close} title={reporting ? "Report this video" : "Share"}>
      {reporting ? (
        <div className="report">
          <p className="muted small">
            Reports are anonymous. Our moderation team reviews food-safety and harassment reports within 24 hours.
          </p>
          <div className="reason-list">
            {["Not food-related", "Spam or misleading", "Unsafe food handling", "Harassment or hate", "Copyright violation"].map(
              (r) => (
                <button
                  key={r}
                  className={`reason${reason === r ? " active" : ""}`}
                  onClick={() => setReason(r)}
                >
                  <span>{r}</span>
                  <span className="radio" aria-hidden="true" />
                </button>
              )
            )}
          </div>
          <button
            className="btn btn-primary btn-block"
            disabled={!reason}
            onClick={() => {
              toast("Report sent — moderation reviews within 24 hours");
              close();
            }}
          >
            Submit report
          </button>
        </div>
      ) : (
        <div className="share">
          <p className="muted small share-title">“{title}”</p>
          <div className="share-grid">
            {shareTargets.map((t) => (
              <button
                key={t.label}
                className="share-target"
                onClick={() => {
                  if (t.label === "Copy link") {
                    navigator.clipboard?.writeText(`https://table.app/v/${title.slice(0, 8)}`).catch(() => {});
                    toast("Link copied");
                  } else if (t.label === "Post a duet") {
                    toast("Duet draft started — record your side-by-side reply");
                  } else if (t.label === "Stitch 5 seconds") {
                    toast("Stitch ready — clip the first 5 seconds");
                  } else {
                    toast(`${t.label} — pick a destination next`);
                  }
                  if (t.label !== "Copy link") close();
                  else close();
                }}
              >
                <span className="share-icon">
                  <Icon name={t.icon} size={20} />
                </span>
                <span>{t.label}</span>
              </button>
            ))}
          </div>
          <div className="share-list">
            <button
              className="list-row"
              onClick={() => {
                toast("You'll see fewer videos like this");
                close();
              }}
            >
              <Icon name="close" size={18} /> Not interested
            </button>
            <button
              className="list-row"
              onClick={() => {
                toast("This video was suggested from your cooking and saves");
                close();
              }}
            >
              <Icon name="sparkle" size={18} /> Why am I seeing this?
            </button>
            {sponsored && (
              <button
                className="list-row"
                onClick={() => {
                  toast("Paid partnership — the creator was compensated by the brand");
                  close();
                }}
              >
                <Icon name="tag" size={18} /> About this sponsored video
              </button>
            )}
            <button className="list-row danger" onClick={() => setReporting(true)}>
              <Icon name="flame" size={18} /> Report
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

const suggestions = ["Williamsburg, Brooklyn", "Chinatown, Manhattan", "Jackson Heights, Queens", "Hoboken, NJ"];

export function LocationSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { location, setCity, useMyLocation } = useStore();
  const [city, setCityInput] = useState(location.label);

  return (
    <Sheet open={open} onClose={onClose} title="Your location">
      <div className="loc-sheet">
        <p className="muted small">
          TABLE uses your location to rank local spots, nearby creators, and prices. It is never shown on your profile.
        </p>
        <div className="loc-current">
          <span className="loc-pin">
            <Icon name="pin" size={18} />
          </span>
          <div>
            <strong>{location.label}</strong>
            <span className="muted small">
              {location.status === "granted" ? `Within ${location.radiusKm} km` : "Approximate city only"}
            </span>
          </div>
          <span className={`loc-status ${location.status}`}>
            {location.status === "granted" ? "On" : "Off"}
          </span>
        </div>
        <button
          className="btn btn-primary btn-block"
          onClick={() => {
            useMyLocation();
            onClose();
          }}
        >
          <Icon name="pin" size={18} /> Use my current location
        </button>
        <label className="field">
          <span>Or enter a city</span>
          <div className="field-row">
            <input value={city} onChange={(e) => setCityInput(e.target.value)} placeholder="City or neighborhood" />
            <button
              className="btn btn-ghost"
              onClick={() => {
                if (city.trim()) {
                  setCity(city.trim());
                  onClose();
                }
              }}
            >
              Set
            </button>
          </div>
        </label>
        <div className="suggestions">
          {suggestions.map((s) => (
            <button
              key={s}
              className="chip"
              onClick={() => {
                setCity(s);
                onClose();
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}

export function LocationGate() {
  const { location, useMyLocation, skipLocation, setCity } = useStore();
  const [manual, setManual] = useState(false);
  const [city, setCityInput] = useState("");

  if (location.status !== "unknown") return null;

  return (
    <div className="gate-layer">
      <div className="gate-card">
        <div className="gate-art" aria-hidden="true">
          <div className="gate-ring r1" />
          <div className="gate-ring r2" />
          <div className="gate-ring r3" />
          <span className="gate-dot" />
          <span className="gate-pin p1">🍜</span>
          <span className="gate-pin p2">🌮</span>
          <span className="gate-pin p3">🍗</span>
        </div>
        <span className="eyebrow">One thing first</span>
        <h2>Where are you eating?</h2>
        <p>
          TABLE is built around what's actually near you — food trucks, hidden gems, and the creators cooking two
          neighborhoods over.
        </p>
        <ul className="gate-list">
          <li>
            <Icon name="pin" size={16} /> Local Spots ranked by distance
          </li>
          <li>
            <Icon name="users" size={16} /> Creators and pop-ups near you
          </li>
          <li>
            <Icon name="dollar" size={16} /> Prices that match your city
          </li>
        </ul>
        {manual ? (
          <div className="gate-manual">
            <input
              autoFocus
              value={city}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="e.g. Queens, NY"
              onKeyDown={(e) => {
                if (e.key === "Enter" && city.trim()) setCity(city.trim());
              }}
            />
            <button className="btn btn-primary" disabled={!city.trim()} onClick={() => setCity(city.trim())}>
              Use city
            </button>
          </div>
        ) : (
          <>
            <button className="btn btn-primary btn-block" onClick={useMyLocation}>
              <Icon name="pin" size={18} /> Allow location
            </button>
            <button className="btn btn-quiet btn-block" onClick={() => setManual(true)}>
              Enter a city instead
            </button>
            <button className="gate-skip" onClick={skipLocation}>
              Not now — use Brooklyn, NY
            </button>
          </>
        )}
        <p className="gate-fine">
          <Icon name="lock" size={12} /> Approximate location only. You can change or turn this off in Settings.
        </p>
      </div>
    </div>
  );
}
