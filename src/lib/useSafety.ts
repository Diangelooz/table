import { useCallback } from "react";
import { useStore } from "../store";
import { blockUser, muteUser, unblockUser, unmuteUser } from "./safety";

export type SafetyKind = "block" | "mute";

/** Writes run one by one for the same cook, so a quick Undo cannot lose the race. */
const chains = new Map<string, Promise<void>>();

function queue(key: string, task: () => Promise<void>) {
  const prev = chains.get(key) ?? Promise.resolve();
  const next = prev.then(task, task);
  chains.set(key, next);
  void next.then(() => {
    if (chains.get(key) === next) chains.delete(key);
  });
}

/**
 * Block or mute a cook. The local flag changes at once. The row follows, and
 * the Undo button reverses both. One place for the profile and the post sheet.
 */
export function useSafetyToggle(canSave: boolean) {
  const { userId, blocked, muted, setBlocked, setMuted, toast } = useStore();

  return useCallback(
    (kind: SafetyKind, id: string, handle: string) => {
      const on = !(kind === "block" ? blocked[id] : muted[id]);
      const setFlag = kind === "block" ? setBlocked : setMuted;
      setFlag(id, on);

      const write = (value: boolean) => {
        if (!canSave || !userId) return;
        queue(`${kind}:${id}`, async () => {
          let error: string | undefined;
          if (kind === "block") {
            ({ error } = value ? await blockUser(userId, id) : await unblockUser(userId, id));
          } else {
            ({ error } = value ? await muteUser(userId, id) : await unmuteUser(userId, id));
          }
          if (error) {
            setFlag(id, !value);
            toast(error);
          }
        });
      };

      if (kind === "block") {
        toast(
          on ? `Blocked @${handle}. Their posts and comments are hidden.` : `Unblocked @${handle}`,
          {
            label: "Undo",
            run: () => {
              setFlag(id, !on);
              toast("Undone");
              write(!on);
            },
          }
        );
      } else {
        toast(on ? `Muted @${handle}. Their posts leave your feed.` : `Unmuted @${handle}`, {
          label: "Undo",
          run: () => {
            setFlag(id, !on);
            toast("Undone");
            write(!on);
          },
        });
      }
      write(on);
    },
    [userId, blocked, muted, setBlocked, setMuted, toast, canSave]
  );
}
