import { creators } from "./data";
import type { Creator } from "./types";

const LIMIT = 3;

/** Three seeded cooks to offer, skipping the ones you follow or hide. */
export function suggestCooks(
  following: Record<string, boolean>,
  blocked: Record<string, boolean>,
  muted: Record<string, boolean>
): Creator[] {
  return creators
    .filter((c) => !following[c.id] && !blocked[c.id] && !muted[c.id])
    .slice(0, LIMIT);
}
