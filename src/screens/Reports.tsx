import { useCallback, useEffect, useState } from "react";
import { relativeTime } from "../lib/content";
import {
  fetchReports,
  isAdmin,
  setReportStatus,
  type ReportRow,
} from "../lib/safety";
import { navigate } from "../router";
import { useStore } from "../store";
import { EmptyState, Icon, ScreenHeader } from "../ui";

/** Admin only: the queue of reports that no one has handled yet. */
export default function Reports() {
  const { userId, toast } = useStore();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      setAdmin(false);
      return;
    }
    let active = true;
    void isAdmin(userId).then((allowed) => {
      if (active) setAdmin(allowed);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const load = useCallback(async () => {
    const result = await fetchReports();
    if (result.error) {
      setError(result.error);
      setRows([]);
      return;
    }
    setError(null);
    setRows(result.reports);
  }, []);

  useEffect(() => {
    if (admin !== true) return;
    void load();
  }, [admin, load]);

  const act = async (row: ReportRow, status: "hidden" | "kept") => {
    if (!userId) return;
    setBusy(row.id);
    const result = await setReportStatus(row.id, status, userId);
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setRows((current) => (current ?? []).filter((entry) => entry.id !== row.id));
    toast(status === "hidden" ? "Post hidden" : "Post kept");
  };

  if (admin === null) {
    return (
      <div className="screen settings-screen">
        <ScreenHeader title="Reports" onBack={() => navigate("settings")} />
        <p className="muted small settings-body">Checking access…</p>
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="screen settings-screen">
        <ScreenHeader title="Reports" onBack={() => navigate("settings")} />
        <EmptyState icon="lock" title="Not found." />
      </div>
    );
  }

  return (
    <div className="screen settings-screen">
      <ScreenHeader
        title="Reports"
        subtitle="Open reports. Hiding a post takes it out of every feed."
        onBack={() => navigate("settings")}
      />
      <div className="settings-body">
        {error && <p className="fine-print">{error}</p>}

        {rows === null ? (
          <p className="muted small">Loading reports…</p>
        ) : rows.length === 0 ? (
          <EmptyState
            icon="check"
            title="Nothing to review"
            body="Reports show up here when someone sends one."
          />
        ) : (
          rows.map((row) => (
            <article className="card" key={row.id}>
              <div className="card-head">
                <h3>{row.reason}</h3>
                <span className="muted small">{relativeTime(row.createdAt)}</span>
              </div>

              {row.details && <p className="small">{row.details}</p>}

              {row.postCaption !== null || row.postPoster ? (
                <div className="top-video">
                  <img src={row.postPoster ?? "/media/noodles.jpg"} alt="" />
                  <div className="top-video-body">
                    <strong>{row.postCaption || "Untitled post"}</strong>
                    <span className="muted small">Reported post</span>
                    {row.targetRef && (
                      <button
                        className="link-inline"
                        onClick={() => navigate(`post/${row.targetRef ?? ""}`)}
                      >
                        Open post
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="muted small">
                  {row.targetKind === "account"
                    ? "Account report"
                    : row.targetKind === "comment"
                      ? "Comment report"
                      : "No post attached"}
                  {row.targetRef ? ` · ${row.targetRef.slice(0, 40)}` : ""}
                </p>
              )}

              <p className="muted small">
                <Icon name="users" size={13} /> @{row.reporterHandle}
              </p>

              <div className="chip-row">
                <button
                  className="btn btn-primary btn-sm"
                  disabled={busy === row.id}
                  onClick={() => void act(row, "hidden")}
                >
                  {busy === row.id ? "Working…" : "Hide post"}
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  disabled={busy === row.id}
                  onClick={() => void act(row, "kept")}
                >
                  Keep post
                </button>
              </div>
            </article>
          ))
        )}

        <p className="fine-print">
          Three reports on the same post hide it before review.
        </p>
      </div>
    </div>
  );
}
