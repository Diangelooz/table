import { useCallback, useEffect, useState } from "react";
import {
  addKeywordMute,
  fetchBlockedUsers,
  fetchMutedUsers,
  fetchSafetyIds,
  removeKeywordMute,
  unblockUser,
  unmuteUser,
  type SafetyUser,
} from "../lib/safety";
import { goBack } from "../router";
import { useStore } from "../store";
import { Avatar, Chip, EmptyState, Icon, ScreenHeader } from "../ui";

/** Blocked accounts, muted accounts and muted words, in one place. */
export default function Blocked() {
  const { userId, toast, blocked, muted: mutedMap, setBlocked, setMuted } = useStore();
  const [people, setPeople] = useState<SafetyUser[] | null>(null);
  const [muted, setMutedLocal] = useState<SafetyUser[] | null>(null);
  const [words, setWords] = useState<string[] | null>(null);
  const [word, setWord] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) {
      setPeople([]);
      setMutedLocal([]);
      setWords([]);
      return;
    }

    const [blockedResult, mutedResult, idsResult] = await Promise.all([
      fetchBlockedUsers(userId),
      fetchMutedUsers(userId),
      fetchSafetyIds(userId),
    ]);

    const failed = blockedResult.error ?? mutedResult.error ?? idsResult.error;
    setError(failed ?? null);
    setPeople(blockedResult.users);
    setMutedLocal(mutedResult.users);
    setWords(idsResult.words);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const unblock = async (person: SafetyUser) => {
    if (!userId) return;
    setBusy(person.id);
    const result = await unblockUser(userId, person.id);
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (blocked[person.id]) setBlocked(person.id, false);
    setPeople((current) => (current ?? []).filter((entry) => entry.id !== person.id));
    toast(`Unblocked @${person.handle}`);
  };

  const unmute = async (person: SafetyUser) => {
    if (!userId) return;
    setBusy(person.id);
    const result = await unmuteUser(userId, person.id);
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (mutedMap[person.id]) setMuted(person.id, false);
    setMutedLocal((current) => (current ?? []).filter((entry) => entry.id !== person.id));
    toast(`Unmuted @${person.handle}`);
  };

  const addWord = async () => {
    if (!userId) return;
    const clean = word.trim();
    if (!clean) return;
    setBusy("word");
    const result = await addKeywordMute(userId, clean);
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setWords((current) => {
      const next = (current ?? []).filter((entry) => entry !== clean.toLowerCase());
      return [...next, clean.toLowerCase()];
    });
    setWord("");
    toast("Word muted");
  };

  const removeWord = async (entry: string) => {
    if (!userId) return;
    setBusy(entry);
    const result = await removeKeywordMute(userId, entry);
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setWords((current) => (current ?? []).filter((item) => item !== entry));
    toast("Word unmuted");
  };

  const loading = people === null || muted === null || words === null;
  const nothing =
    !loading && people.length === 0 && muted.length === 0 && words.length === 0;

  return (
    <div className="screen settings-screen">
      <ScreenHeader
        title="Blocked and muted"
        subtitle="Private to you"
        onBack={() => goBack("settings")}
      />
      <div className="settings-body">
        {!userId && (
          <p className="fine-print">Sign in to manage blocked and muted accounts.</p>
        )}
        {error && <p className="fine-print">{error}</p>}

        {loading ? (
          <p className="muted small">Loading…</p>
        ) : nothing ? (
          <EmptyState
            icon="userBlocked"
            title="Nothing blocked"
            body="Block a cook from their profile. Their posts leave your feed."
          />
        ) : (
          <>
            <h4 className="section-label">Blocked accounts</h4>
            {people.length === 0 ? (
              <p className="muted small">No blocked accounts.</p>
            ) : (
              people.map((person) => (
                <div key={person.id} className="settings-blocked">
                  <Avatar
                    name={person.name}
                    color={person.color}
                    size={34}
                    src={person.avatarUrl}
                  />
                  <div>
                    <strong>{person.name}</strong>
                    <span className="muted small">@{person.handle}</span>
                  </div>
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={busy === person.id}
                    onClick={() => void unblock(person)}
                  >
                    Unblock
                  </button>
                </div>
              ))
            )}

            <h4 className="section-label">Muted accounts</h4>
            {muted.length === 0 ? (
              <p className="muted small">No muted accounts.</p>
            ) : (
              muted.map((person) => (
                <div key={person.id} className="settings-blocked">
                  <Avatar
                    name={person.name}
                    color={person.color}
                    size={34}
                    src={person.avatarUrl}
                  />
                  <div>
                    <strong>{person.name}</strong>
                    <span className="muted small">@{person.handle}</span>
                  </div>
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={busy === person.id}
                    onClick={() => void unmute(person)}
                  >
                    Unmute
                  </button>
                </div>
              ))
            )}

            <h4 className="section-label">Muted words</h4>
            {words.length === 0 ? (
              <p className="muted small">No muted words.</p>
            ) : (
              <div className="chip-row">
                {words.map((entry) => (
                  <Chip key={entry} onClick={() => void removeWord(entry)}>
                    {entry} <Icon name="close" size={12} />
                  </Chip>
                ))}
              </div>
            )}

            {userId && (
              <label className="field">
                <span>Mute a word</span>
                <div className="field-row">
                  <input
                    value={word}
                    maxLength={60}
                    onChange={(event) => setWord(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") void addWord();
                    }}
                    placeholder="e.g. giveaway"
                  />
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={busy === "word" || word.trim().length < 2}
                    onClick={() => void addWord()}
                  >
                    Add
                  </button>
                </div>
              </label>
            )}
          </>
        )}

        <p className="fine-print">
          Blocking also ends follows in both directions. Muting hides posts without
          telling the other person.
        </p>
      </div>
    </div>
  );
}
