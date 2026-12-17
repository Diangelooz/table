import { useEffect, useState } from "react";
import { goBack, navigate } from "../router";
import { SEARCH_HISTORY_KEY, APP_VERSION, notificationRows, type NotificationKey } from "../settings";
import { useStore } from "../store";
import { Icon, ScreenHeader, Segmented, Sheet } from "../ui";
import { LocationSheet } from "../sheets";
import { supabase } from "../lib/supabase";
import { isAdmin } from "../lib/safety";
import { exportFileName, exportMyData, loadNotifyPrefs, saveNotifyPrefs } from "../lib/account";
import { disablePush, enablePush, pushState, type PushState } from "../lib/push";
import { distanceLabel, kmToMiles, milesToKm, unitsSummary, type Units } from "../units";
import type { IconName } from "../ui";

type SheetKind = "password" | "report" | "feedback" | "delete" | null;

const reportKinds = [
  { key: "video", label: "A video" },
  { key: "comment", label: "A comment" },
  { key: "account", label: "An account" },
  { key: "other", label: "Something else" },
] as const;

const reportReasons = [
  "Unsafe food handling",
  "Not food-related",
  "Spam or misleading",
  "Harassment or hate",
  "Copyright violation",
  "Something else",
];

function readHistoryCount(): number {
  try {
    const raw = window.localStorage.getItem(SEARCH_HISTORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function ToggleRow({
  title,
  hint,
  checked,
  onChange,
}: {
  title: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="switch-row">
      <span>
        <strong>{title}</strong>
        {hint && <span className="muted small">{hint}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="switch" />
    </label>
  );
}

export default function Settings({ section }: { section?: string }) {
  const store = useStore();
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reportKind, setReportKind] = useState<(typeof reportKinds)[number]["key"]>("video");
  const [reportRef, setReportRef] = useState("");
  const [reportReason, setReportReason] = useState<string | null>(null);
  const [reportDetails, setReportDetails] = useState("");
  const [reportError, setReportError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [deleteWord, setDeleteWord] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [historyCount, setHistoryCount] = useState(readHistoryCount);
  const [locOpen, setLocOpen] = useState(false);
  // Sub-screens are routes, so the hardware back button returns to Settings.
  const unitsOpen = section === "units";
  const [quietFrom, setQuietFrom] = useState<number | null>(null);
  const [quietTo, setQuietTo] = useState<number | null>(null);
  const [admin, setAdmin] = useState(false);

  const units = store.prefs.units;
  const imperialDistance = units.distance === "imperial";
  const setUnit = (patch: Partial<Units>) =>
    store.setPrefs({ units: { ...store.prefs.units, ...patch }, unitsAuto: false });

  const [push, setPush] = useState<PushState>("off");
  const [pushBusy, setPushBusy] = useState(false);

  // Push goes out from the server, so the switches and quiet hours are stored
  // on the profile as well as on this device.
  useEffect(() => {
    if (!store.userId) {
      setQuietFrom(null);
      setQuietTo(null);
      return;
    }
    let active = true;
    void loadNotifyPrefs(store.userId).then((result) => {
      if (!active || result.error) return;
      setQuietFrom(result.quietFrom);
      setQuietTo(result.quietTo);
      if (typeof result.prefs.replies === "boolean") {
        store.setPrefs({
          notifications: {
            ...store.prefs.notifications,
            replies: result.prefs.replies,
            likes: result.prefs.likes !== false,
            followers: result.prefs.followers !== false,
          },
        });
      }
    });
    void isAdmin(store.userId).then((value) => {
      if (active) setAdmin(value);
    });
    return () => {
      active = false;
    };
    // The prefs themselves are written by the toggles below, not read here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.userId]);

  useEffect(() => {
    let active = true;
    void pushState(store.userId).then((next) => {
      if (active) setPush(next);
    });
    return () => {
      active = false;
    };
  }, [store.userId]);

  const persistNotify = async (
    prefs: Record<string, boolean>,
    from: number | null = quietFrom,
    to: number | null = quietTo
  ) => {
    const result = await saveNotifyPrefs(prefs, from, to);
    if (result.error) store.toast(result.error);
  };

  const setNotification = (key: NotificationKey, value: boolean) => {
    const next = { ...store.prefs.notifications, [key]: value };
    store.setPrefs({ notifications: next });
    void persistNotify(next);
  };

  const setQuiet = (next: { from: number | null; to: number | null }) => {
    setQuietFrom(next.from);
    setQuietTo(next.to);
    void persistNotify(store.prefs.notifications, next.from, next.to);
  };

  const turnOnPush = async () => {
    if (!store.userId) {
      store.toast("Sign in to turn on push");
      return;
    }
    setPushBusy(true);
    try {
      const next = await enablePush(store.userId);
      setPush(next);
      store.toast(
        next === "on"
          ? "Push on"
          : next === "blocked"
            ? "Blocked in browser settings"
            : "Not changed"
      );
    } catch (err) {
      store.toast(err instanceof Error ? err.message : "Push could not turn on.");
    } finally {
      setPushBusy(false);
    }
  };

  const turnOffPush = async () => {
    if (!store.userId) return;
    setPushBusy(true);
    try {
      await disablePush(store.userId);
      setPush("off");
      store.toast("Push off");
    } finally {
      setPushBusy(false);
    }
  };

  const savePassword = async () => {
    setPasswordError(null);
    if (password.length < 8) {
      setPasswordError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setPasswordError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    const result = await store.updatePassword(password);
    setBusy(false);
    if (result.error) {
      setPasswordError(result.error);
      return;
    }
    setSheet(null);
    setPassword("");
    setConfirm("");
    store.toast("Password updated");
  };

  const sendReport = async () => {
    setReportError(null);
    if (!reportReason) return;
    if (!supabase) {
      setReportError("Reporting needs a connected project.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("reports").insert({
      reporter_id: store.userId,
      target_kind: reportKind,
      target_ref: reportRef.trim() || null,
      reason: reportReason,
      details: reportDetails.trim() || null,
    });
    setBusy(false);
    if (error) {
      setReportError(
        /does not exist|schema cache|relation/i.test(error.message)
          ? "Reporting isn't set up in this database yet."
          : error.message,
      );
      return;
    }
    setSheet(null);
    setReportReason(null);
    setReportRef("");
    setReportDetails("");
    store.toast("Report sent");
  };

  const downloadBlob = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = exportFileName();
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const exportData = async () => {
    // The server copy has every post, comment, like and save. The device copy
    // is the fallback for a signed out or un-migrated project.
    const remote = await exportMyData();
    if (remote.blob) {
      downloadBlob(remote.blob);
      store.toast("Data export downloaded");
      return;
    }

    const payload = {
      exportedAt: new Date().toISOString(),
      account: { email: store.authEmail, emailVerified: store.authEmailConfirmed, userId: store.userId },
      profile: store.profile,
      posts: store.myPosts,
      drafts: store.drafts,
      likes: Object.keys(store.liked).filter((id) => store.liked[id]),
      savedVideos: Object.keys(store.savedVideos).filter((id) => store.savedVideos[id]),
      recipeBox: Object.keys(store.recipeBox).filter((id) => store.recipeBox[id]),
      savedSpots: Object.keys(store.savedSpots).filter((id) => store.savedSpots[id]),
      following: Object.keys(store.following).filter((id) => store.following[id]),
      blocked: Object.keys(store.blocked).filter((id) => store.blocked[id]),
      preferences: store.prefs,
      location: store.location,
    };
    downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    store.toast(remote.error ? `${remote.error} Device copy downloaded.` : "Data export downloaded");
  };

  const toggleLikes = async () => {
    const next = !store.profile.likesPublic;
    store.updateProfile({ likesPublic: next });
    const result = await store.saveProfile({ likesPublic: next });
    if (result.error) {
      store.updateProfile({ likesPublic: !next });
      store.toast(result.error);
      return;
    }
    store.toast(next ? "Likes are public" : "Likes are private");
  };

  const copyDiagnostics = () => {
    const text = [
      `TABLE ${APP_VERSION}`,
      `route: ${window.location.hash || "#/feed"}`,
      `signed in: ${store.signedIn ? "yes" : "no"} (${store.authEmail ?? "no email"})`,
      `browser: ${navigator.userAgent}`,
      `viewport: ${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}x`,
      `theme: ${store.theme} · motion: ${store.prefs.reduceMotion ? "reduced" : "default"}`,
      `posts: ${store.myPosts.length} · drafts: ${store.drafts.length}`,
      `location: ${store.location.label} (${store.location.status}, ${distanceLabel(store.location.radiusKm, units.distance)})`,
      `units: ${unitsSummary(units)}`,
    ].join("\n");
    navigator.clipboard?.writeText(text).catch(() => {});
    store.toast("Diagnostics copied");
  };

  const copyFeedback = () => {
    const text = feedback.trim() || "(no message typed)";
    navigator.clipboard?.writeText(text).catch(() => {});
    store.toast("Feedback copied");
  };

  const removeAccount = async () => {
    setDeleteError(null);
    setBusy(true);
    const result = await store.deleteAccount();
    setBusy(false);
    // store.deleteAccount runs delete_my_account and clears this device.
    if (result.error) {
      setDeleteError(result.error);
      return;
    }
    store.toast("Account deleted");
  };

  const row = (icon: IconName, label: string, onClick: () => void, right?: string) => (
    <button className="list-row" onClick={onClick}>
      <Icon name={icon} size={17} /> {label}
      {right && <span className="muted small">{right}</span>}
      {!right && <Icon name="chevron" size={15} />}
    </button>
  );

  if (unitsOpen) {
    return (
      <div className="screen settings-screen">
        <ScreenHeader title="Measurement & units"           onBack={() => goBack("settings")} />
        <div className="settings-body">
          <div className="unit-block">
            <strong>Distance</strong>
            <Segmented
              options={[
                { value: "imperial", label: "Imperial (mi)" },
                { value: "metric", label: "Metric (km)" },
              ]}
              value={units.distance}
              onChange={(distance) => setUnit({ distance })}
            />
          </div>
          <div className="unit-block">
            <strong>Recipe measurements</strong>
            <Segmented
              options={[
                { value: "imperial", label: "Imperial (cup, tbsp, oz)" },
                { value: "metric", label: "Metric (g, kg, ml)" },
              ]}
              value={units.recipes}
              onChange={(recipes) => setUnit({ recipes })}
            />
          </div>
          <div className="unit-block">
            <strong>Temperature</strong>
            <Segmented
              options={[
                { value: "fahrenheit", label: "Fahrenheit (°F)" },
                { value: "celsius", label: "Celsius (°C)" },
              ]}
              value={units.temperature}
              onChange={(temperature) => setUnit({ temperature })}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="screen settings-screen">
      <ScreenHeader title="Settings" onBack={() => goBack("profile")} />

      <div className="settings-body">
        <h4 className="section-label">Account</h4>
        <div className="settings-fact">
          <span className="settings-fact-icon">
            <Icon name="user" size={17} />
          </span>
          <div>
            <strong>{store.authEmail ?? "Not signed in"}</strong>
            <span className="muted small">
              {store.authEmailConfirmed ? "Email verified" : "Email not verified yet"}
            </span>
          </div>
          {store.authEmailConfirmed ? (
            <span className="settings-badge">Verified</span>
          ) : (
            <button
              className="settings-badge action"
              onClick={async () => {
                if (!store.authEmail) return;
                const result = await store.resendVerification(store.authEmail);
                store.toast(result.error ?? "Verification email sent");
              }}
            >
              Resend
            </button>
          )}
        </div>
        {row("user", "Edit profile", () => navigate("edit-profile"))}
        {row("lock", "Change password", () => setSheet("password"))}
        {row("pin", "Location", () => setLocOpen(true), store.location.label)}
        {row("repost", "Sign out of all devices", async () => {
          await store.signOutEverywhere();
        })}
        {row("arrow", "Sign out", async () => {
          await store.signOut();
          store.toast("Signed out");
        })}

        <h4 className="section-label">Notifications</h4>
        <div className="settings-permission">
          <div>
            <strong>
              {push === "on"
                ? "Push on"
                : push === "blocked"
                  ? "Push blocked in your browser"
                  : push === "unsupported"
                    ? "This browser can't show notifications"
                    : push === "unconfigured"
                      ? "Push is not on yet"
                      : "Push off"}
            </strong>
            {push === "off" && <span className="muted small">Tap Allow to get alerts.</span>}
            {push === "blocked" && (
              <span className="muted small">Allow it in browser settings.</span>
            )}
            {push === "unsupported" && (
              <span className="muted small">Open the site in Chrome or Safari.</span>
            )}
            {push === "unconfigured" && (
              <span className="muted small">The owner must add the key.</span>
            )}
          </div>
          {push === "off" && (
            <button className="btn btn-ghost btn-sm" onClick={turnOnPush} disabled={pushBusy}>
              Allow
            </button>
          )}
          {push === "on" && (
            <button className="btn btn-ghost btn-sm" onClick={turnOffPush} disabled={pushBusy}>
              Turn off
            </button>
          )}
        </div>
        {notificationRows.map((entry) => (
          <ToggleRow
            key={entry.key}
            title={entry.title}
            checked={store.prefs.notifications[entry.key]}
            onChange={(next) => setNotification(entry.key, next)}
          />
        ))}
        <div className="settings-quiet">
          <div>
            <strong>Quiet hours</strong>
            <span className="muted small">No push in this window. Times use UTC.</span>
          </div>
          <div className="settings-quiet-selects">
            <label className="field">
              <span>From</span>
              <select
                value={quietFrom ?? ""}
                onChange={(event) =>
                  setQuiet({
                    from: event.target.value === "" ? null : Number(event.target.value),
                    to: quietTo,
                  })
                }
              >
                <option value="">Off</option>
                {Array.from({ length: 24 }, (_, hour) => (
                  <option key={hour} value={hour}>
                    {String(hour).padStart(2, "0")}:00
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>To</span>
              <select
                value={quietTo ?? ""}
                onChange={(event) =>
                  setQuiet({
                    from: quietFrom,
                    to: event.target.value === "" ? null : Number(event.target.value),
                  })
                }
              >
                <option value="">Off</option>
                {Array.from({ length: 24 }, (_, hour) => (
                  <option key={hour} value={hour}>
                    {String(hour).padStart(2, "0")}:00
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <h4 className="section-label">Privacy &amp; location</h4>
        <ToggleRow
          title="Nearby tab"
          checked={store.prefs.nearbyFeed}
          onChange={(next) => store.setPrefs({ nearbyFeed: next })}
        />
        <div className="settings-slider">
          <div>
            <strong>Radius</strong>
            <span className="muted small">
              {store.location.status === "granted"
                ? `${distanceLabel(store.location.radiusKm, units.distance)} around ${store.location.label}`
                : "Set a city or allow location first"}
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={imperialDistance ? 16 : 25}
            step={1}
            value={imperialDistance ? Math.round(kmToMiles(store.location.radiusKm)) : store.location.radiusKm}
            disabled={store.location.status !== "granted"}
            onChange={(event) => {
              const value = Number(event.target.value);
              store.setRadius(imperialDistance ? Math.round(milesToKm(value)) : value);
            }}
            aria-label={imperialDistance ? "Search radius in miles" : "Search radius in kilometres"}
          />
        </div>
        <button className="list-row" onClick={() => navigate("settings/units")}>
          <Icon name="settings" size={17} /> Measurement &amp; units
          <span className="muted small">{unitsSummary(units)}</span>
          <Icon name="chevron" size={15} />
        </button>
        <ToggleRow
          title="Show my likes on my profile"
          checked={store.profile.likesPublic}
          onChange={() => {
            void toggleLikes();
          }}
        />
        <button
          className="btn btn-ghost btn-block"
          onClick={() => {
            store.setPrefs({ nearbyFeed: store.prefs.nearbyFeed });
            void store.useMyLocation().then((reason) => {
              if (reason) store.toast(reason);
            });
          }}
          disabled={store.locating}
        >
          <Icon name="pin" size={16} /> {store.locating ? "Asking your browser…" : "Refresh my location"}
        </button>

        <h4 className="section-label">Your data</h4>
        {row("clock", "Clear search history", () => {
          try {
            window.localStorage.removeItem(SEARCH_HISTORY_KEY);
          } catch {
            /* nothing stored */
          }
          setHistoryCount(0);
          store.toast("Search history cleared");
        }, historyCount ? `${historyCount} saved` : "Empty")}
        {row("sparkle", "Reset For You", () => {
          store.resetTaste();
          store.toast("Taste reset");
        })}
        {row("arrow", "Export my data", () => void exportData())}
        <div className="settings-drafts">
          <div className="settings-drafts-head">
            <strong>Drafts</strong>
            <span className="muted small">{store.drafts.length}</span>
          </div>
          {store.drafts.map((draft) => (
            <div key={draft.id} className="settings-draft">
              <img src={draft.poster} alt="" />
              <div>
                <strong>{draft.caption || "Untitled draft"}</strong>
                <span className="muted small">{draft.cuisine}</span>
              </div>
              <button
                className="icon-btn"
                aria-label="Delete draft"
                onClick={() => {
                  store.deleteDraft(draft.id);
                  store.toast("Draft deleted");
                }}
              >
                <Icon name="close" size={15} />
              </button>
            </div>
          ))}
        </div>

        {row("userBlocked", "Blocked and muted", () => navigate("safety"))}

        <h4 className="section-label">Trust &amp; safety</h4>
        {row("flame", "Report a problem", () => setSheet("report"))}
        {admin && row("eye", "Reports", () => navigate("reports"))}
        {row("book", "Food-safety guidelines", () => navigate("legal/food-safety"))}
        {row("users", "Community guidelines", () => navigate("legal/guidelines"))}

        <h4 className="section-label">Accessibility</h4>
        <ToggleRow
          title="Reduce motion"
          hint="Turns off animations."
          checked={store.prefs.reduceMotion}
          onChange={(next) => store.setPrefs({ reduceMotion: next })}
        />
        <ToggleRow
          title="Larger text"
          hint="10% bigger text."
          checked={store.prefs.largeText}
          onChange={(next) => store.setPrefs({ largeText: next })}
        />
        <ToggleRow
          title="Haptics"
          hint="Vibrates on like and record."
          checked={store.prefs.haptics}
          onChange={(next) => store.setPrefs({ haptics: next })}
        />

        <h4 className="section-label">Help</h4>
        {row("send", "Send feedback", () => setSheet("feedback"))}
        {row("arrow", "Copy diagnostics", copyDiagnostics)}

        <h4 className="section-label">Legal</h4>
        {row("book", "Terms of Service", () => navigate("legal/terms"))}
        {row("lock", "Privacy Policy", () => navigate("legal/privacy"))}

        <h4 className="section-label">About</h4>
        {row("sparkle", "Version", () => store.toast(`TABLE ${APP_VERSION}, preview build`), APP_VERSION)}
        <p className="settings-note">Food advice comes from people, not doctors.</p>

        <h4 className="section-label danger-label">Danger zone</h4>
        <button className="list-row danger" onClick={() => setSheet("delete")}>
          <Icon name="close" size={17} /> Delete account
          <Icon name="chevron" size={15} />
        </button>
        <p className="settings-note">Deletes your profile, posts and account. Cannot be undone.</p>
      </div>

      <Sheet open={sheet === "password"} onClose={() => setSheet(null)} title="Change password">
        <div className="settings-sheet">
          <label className="field">
            <span>New password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
            />
          </label>
          <label className="field">
            <span>Confirm new password</span>
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="new-password"
            />
          </label>
          {passwordError && <p className="loc-error">{passwordError}</p>}
          <button className="btn btn-primary btn-block" disabled={busy} onClick={() => void savePassword()}>
            {busy ? "Saving…" : "Update password"}
          </button>
          <p className="fine-print">Other devices stay signed in.</p>
        </div>
      </Sheet>

      <Sheet open={sheet === "report"} onClose={() => setSheet(null)} title="Report a problem">
        <div className="settings-sheet">
          <p className="muted small">Anonymous. Goes to moderation.</p>
          <div className="segmented report-kinds">
            {reportKinds.map((kind) => (
              <button
                key={kind.key}
                className={reportKind === kind.key ? "active" : ""}
                onClick={() => setReportKind(kind.key)}
              >
                {kind.label}
              </button>
            ))}
          </div>
          <label className="field">
            <span>Link or reference (optional)</span>
            <input
              value={reportRef}
              onChange={(event) => setReportRef(event.target.value)}
              placeholder="Video link, username, or where you saw it"
            />
          </label>
          <div className="reason-list">
            {reportReasons.map((reason) => (
              <button
                key={reason}
                className={`reason${reportReason === reason ? " active" : ""}`}
                onClick={() => setReportReason(reason)}
              >
                <span>{reason}</span>
                <span className="radio" aria-hidden="true" />
              </button>
            ))}
          </div>
          <label className="field">
            <span>What happened? (optional)</span>
            <textarea
              rows={3}
              value={reportDetails}
              onChange={(event) => setReportDetails(event.target.value)}
              placeholder="Details"
            />
          </label>
          {reportError && <p className="loc-error">{reportError}</p>}
          <button
            className="btn btn-primary btn-block"
            disabled={!reportReason || busy}
            onClick={() => void sendReport()}
          >
            {busy ? "Sending…" : "Submit report"}
          </button>
        </div>
      </Sheet>

      <Sheet open={sheet === "feedback"} onClose={() => setSheet(null)} title="Send feedback">
        <div className="settings-sheet">
          <p className="muted small">No mail server in this build. Copy it and send it to the team.</p>
          <label className="field">
            <span>Your message</span>
            <textarea
              rows={5}
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
              placeholder="What should we fix or build?"
            />
          </label>
          <button className="btn btn-primary btn-block" onClick={copyFeedback}>
            <Icon name="arrow" size={16} /> Copy feedback
          </button>
          <button className="btn btn-ghost btn-block" onClick={copyDiagnostics}>
            Copy diagnostics with it
          </button>
        </div>
      </Sheet>

      <Sheet open={sheet === "delete"} onClose={() => setSheet(null)} title="Delete account">
        <div className="settings-sheet">
          <p className="muted small">Deletes your account, profile and posts. Cannot be undone.</p>
          <label className="field">
            <span>Type “delete” to confirm</span>
            <input value={deleteWord} onChange={(event) => setDeleteWord(event.target.value)} placeholder="delete" />
          </label>
          {deleteError && <p className="loc-error">{deleteError}</p>}
          <button
            className="btn btn-danger btn-block"
            disabled={deleteWord.trim().toLowerCase() !== "delete" || busy}
            onClick={() => void removeAccount()}
          >
            {busy ? "Deleting…" : "Delete my account"}
          </button>
          <button className="btn btn-ghost btn-block" onClick={() => setSheet(null)}>
            Keep my account
          </button>
        </div>
      </Sheet>

      <LocationSheet open={locOpen} onClose={() => setLocOpen(false)} />
    </div>
  );
}
