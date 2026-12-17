import { useState } from "react";
import { useStore } from "./store";
import { navigate, useRoute } from "./router";
import {
  addPostToCollection,
  createCollection,
  listCollections,
  listPostCollectionIds,
  removePostFromCollection,
  type Collection,
} from "./lib/collections";
import { copyPostLink, sharePost } from "./lib/links";
import { isPostId, reportPost } from "./lib/safety";
import { useSafetyToggle } from "./lib/useSafety";
import { distanceLabel } from "./units";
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
  postId,
  duetsOff,
  authorId,
  authorHandle,
  onNotInterested,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sponsored?: boolean;
  /** Real post id. Seeded demo videos have none. */
  postId?: string;
  duetsOff?: boolean;
  /** Cook who made the post, for block and mute. */
  authorId?: string;
  authorHandle?: string;
  onNotInterested?: () => void;
}) {
  const { toast, userId, signedIn, blocked, muted } = useStore();
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [picking, setPicking] = useState(false);
  const [collections, setCollections] = useState<Collection[] | null>(null);
  const [inCollections, setInCollections] = useState<string[]>([]);
  const [collectionError, setCollectionError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyCollection, setBusyCollection] = useState<string | null>(null);
  const otherCook = Boolean(authorId) && authorId !== userId;
  const canSave = signedIn && Boolean(userId) && isPostId(authorId);
  const toggleSafety = useSafetyToggle(canSave);

  const close = () => {
    setReporting(false);
    setReason(null);
    setPicking(false);
    setCollectionError(null);
    setNewName("");
    onClose();
  };

  const loadCollections = async (owner: string, post: string) => {
    setCollectionError(null);
    setCollections(null);
    const [list, held] = await Promise.all([
      listCollections(owner),
      listPostCollectionIds(owner, post),
    ]);
    setCollectionError(list.error ?? held.error ?? null);
    setCollections(list.collections);
    setInCollections(held.ids);
  };

  const openCollections = () => {
    if (!postId || !isPostId(postId)) {
      toast("Collections work on real posts");
      close();
      return;
    }
    if (!signedIn || !userId) {
      toast("Sign in to save to a collection");
      close();
      return;
    }
    setPicking(true);
    void loadCollections(userId, postId);
  };

  const toggleCollection = async (collection: Collection) => {
    if (!postId) return;
    const held = inCollections.includes(collection.id);
    setBusyCollection(collection.id);
    setInCollections((prev) =>
      held ? prev.filter((id) => id !== collection.id) : [...prev, collection.id]
    );
    const { error } = held
      ? await removePostFromCollection(collection.id, postId)
      : await addPostToCollection(collection.id, postId);
    setBusyCollection(null);
    if (error) {
      setInCollections((prev) =>
        held ? [...prev, collection.id] : prev.filter((id) => id !== collection.id)
      );
      toast(error);
      return;
    }
    toast(held ? `Removed from ${collection.name}` : `Saved to ${collection.name}`);
  };

  const createAndAdd = async () => {
    if (!userId || !postId || !newName.trim()) return;
    setCreating(true);
    const { collection, error } = await createCollection(userId, newName);
    if (error || !collection) {
      setCreating(false);
      if (error) setCollectionError(error);
      return;
    }
    const added = await addPostToCollection(collection.id, postId);
    setCreating(false);
    if (added.error) {
      setCollectionError(added.error);
      return;
    }
    setCollections((prev) => [...(prev ?? []), collection]);
    setInCollections((prev) => [...prev, collection.id]);
    setNewName("");
    toast(`Saved to ${collection.name}`);
  };

  const changeSafety = (kind: "block" | "mute") => {
    if (!authorId) return;
    toggleSafety(kind, authorId, authorHandle ?? "this cook");
    close();
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={reporting ? "Report this video" : picking ? "Collections" : "Share"}
    >
      {reporting ? (
        <div className="report">
          <p className="muted small">Anonymous. Reviewed within 24 hours.</p>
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
            disabled={!reason || sending}
            onClick={async () => {
              if (!reason) return;
              if (!postId || !signedIn || !userId) {
                toast("Report sent");
                close();
                return;
              }
              setSending(true);
              const { error } = await reportPost(userId, postId, reason);
              setSending(false);
              if (error) {
                toast(error);
                return;
              }
              toast("Report sent");
              close();
            }}
          >
            {sending ? "Sending…" : "Submit report"}
          </button>
        </div>
      ) : picking ? (
        <div className="collections">
          <p className="muted small">Private lists. Only you see them.</p>
          {collectionError && <p className="loc-error">{collectionError}</p>}
          {collections === null ? (
            <p className="muted small">Loading your collections…</p>
          ) : collections.length === 0 ? (
            <p className="muted small">No collections yet. Make one below.</p>
          ) : (
            <div className="share-list">
              {collections.map((collection) => {
                const held = inCollections.includes(collection.id);
                return (
                  <button
                    key={collection.id}
                    className="list-row"
                    disabled={busyCollection === collection.id}
                    onClick={() => void toggleCollection(collection)}
                  >
                    <Icon name={held ? "check" : "plus"} size={18} />{" "}
                    {collection.name}
                  </button>
                );
              })}
            </div>
          )}
          <label className="field">
            <span>New collection</span>
            <div className="field-row">
              <input
                value={newName}
                maxLength={40}
                placeholder="Weeknight dinners"
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void createAndAdd();
                }}
              />
              <button
                className="btn btn-ghost"
                disabled={!newName.trim() || creating}
                onClick={() => void createAndAdd()}
              >
                {creating ? "Making…" : "Create"}
              </button>
            </div>
          </label>
          <button className="btn btn-primary btn-block" onClick={close}>
            Done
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
                    if (postId) {
                      void copyPostLink(postId).then((ok) =>
                        toast(ok ? "Link copied" : "Could not copy the link")
                      );
                    } else {
                      toast("Copy link works on real posts");
                    }
                  } else if (t.label === "Send to a friend") {
                    if (postId) {
                      void sharePost(postId, title).then((result) => {
                        if (result === "copied") toast("Link copied");
                        if (result === "failed") toast("Could not share the link");
                      });
                    } else {
                      toast(t.label);
                    }
                  } else if (t.label === "Post a duet") {
                    if (!postId) toast("Duets work on real posts");
                    else if (duetsOff) toast("Duets are off for this post");
                    else if (!signedIn) toast("Sign in to make a duet");
                    else navigate(`duet/${postId}`);
                  } else if (t.label === "Add to a collection") {
                    openCollections();
                    return;
                  } else if (t.label === "Stitch 5 seconds") {
                    toast("Stitch ready");
                  } else {
                    toast(t.label);
                  }
                  close();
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
                if (postId && onNotInterested) onNotInterested();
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
                  toast("Creator was paid by the brand");
                  close();
                }}
              >
                <Icon name="tag" size={18} /> About this sponsored video
              </button>
            )}
            {otherCook && (
              <>
                <button className="list-row" onClick={() => changeSafety("mute")}>
                  <Icon name="userBlocked" size={18} />{" "}
                  {authorId && muted[authorId]
                    ? `Unmute @${authorHandle}`
                    : `Mute @${authorHandle}`}
                </button>
                <button className="list-row" onClick={() => changeSafety("block")}>
                  <Icon name="lock" size={18} />{" "}
                  {authorId && blocked[authorId]
                    ? `Unblock @${authorHandle}`
                    : `Block @${authorHandle}`}
                </button>
              </>
            )}
            <button
              className="list-row danger" onClick={() => setReporting(true)}
            >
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
  const { location, setCity, useMyLocation, locating, prefs } = useStore();
  const [city, setCityInput] = useState(location.label);
  const [error, setError] = useState<string | null>(null);

  return (
    <Sheet open={open} onClose={onClose} title="Your location">
      <div className="loc-sheet">
        <p className="muted small">Ranks spots and prices nearby. Never shown on your profile.</p>
        <div className="loc-current">
          <span className="loc-pin">
            <Icon name="pin" size={18} />
          </span>
          <div>
            <strong>{location.label}</strong>
            <span className="muted small">
              {location.status === "granted"
                ? `Within ${distanceLabel(location.radiusKm, prefs.units.distance)}`
                : "Approximate city only"}
            </span>
          </div>
          <span className={`loc-status ${location.status}`}>
            {location.status === "granted" ? "On" : "Off"}
          </span>
        </div>
        <button
          className="btn btn-primary btn-block"
          disabled={locating}
          onClick={async () => {
            setError(null);
            setError(await useMyLocation());
          }}
        >
          <Icon name="pin" size={18} /> {locating ? "Asking your browser…" : "Use my current location"}
        </button>
        {error && <p className="loc-error">{error}</p>}
        <p className="fine-print">Approximate area only. Never your street address.</p>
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
  const { location, useMyLocation, skipLocation, setCity, locating } = useStore();
  const [manual, setManual] = useState(false);
  const [city, setCityInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const route = useRoute();

  // Settings and the legal pages stay usable before location is set.
  if (route.name === "settings" || route.name === "legal") return null;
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
        <span className="eyebrow">Your area</span>
        <h2>Where do you eat?</h2>
        <p>Set your area to see spots nearby.</p>
        <ul className="gate-list">
          <li>
            <Icon name="pin" size={16} /> Spots near you
          </li>
          <li>
            <Icon name="users" size={16} /> Creators nearby
          </li>
          <li>
            <Icon name="dollar" size={16} /> Prices in your currency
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
            <button
              className="btn btn-primary btn-block"
              disabled={locating}
              onClick={async () => {
                setError(null);
                setError(await useMyLocation());
              }}
            >
              <Icon name="pin" size={18} /> {locating ? "Asking your browser…" : "Allow location"}
            </button>
            {error && <p className="loc-error">{error}</p>}
            <button className="btn btn-quiet btn-block" onClick={() => setManual(true)}>
              Enter a city instead
            </button>
            <button className="gate-skip" onClick={skipLocation}>
              Not now, use Brooklyn, NY
            </button>
          </>
        )}
        <p className="gate-fine">
          <Icon name="lock" size={12} /> Approximate only. Change it in Settings.
        </p>
      </div>
    </div>
  );
}
