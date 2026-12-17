import { deviceUnits, type Units } from "./units";

/** Preferences saved on this device. Nothing here is a placeholder: every
 * switch below changes what the app actually does. */
export interface Prefs {
  notifications: {
    replies: boolean;
    likes: boolean;
    followers: boolean;
    nearby: boolean;
    digest: boolean;
  };
  /** Hide the Nearby tab in the feed. */
  nearbyFeed: boolean;
  reduceMotion: boolean;
  largeText: boolean;
  /** Vibrate on like and on the camera shutter. */
  haptics: boolean;
  units: Units;
  /** True until someone changes a unit switch, so sharing location can still
   * set the units their country uses. */
  unitsAuto: boolean;
}

export const defaultPrefs: Prefs = {
  notifications: { replies: true, likes: true, followers: true, nearby: false, digest: false },
  nearbyFeed: true,
  reduceMotion: false,
  largeText: false,
  haptics: true,
  units: deviceUnits(),
  unitsAuto: true,
};

export const APP_VERSION = "0.3.0";

/** Where the search screen keeps recent queries on this device. */
export const SEARCH_HISTORY_KEY = "table:searches";

/** Fills in keys added since the prefs were last written. */
export function normalizePrefs(value: unknown): Prefs {
  const raw = (value ?? {}) as Partial<Prefs>;
  const units = { ...defaultPrefs.units, ...(raw.units ?? {}) };
  // Guard against a hand-edited or outdated stored value.
  if (!["imperial", "metric"].includes(units.distance)) units.distance = defaultPrefs.units.distance;
  if (!["imperial", "metric"].includes(units.recipes)) units.recipes = defaultPrefs.units.recipes;
  if (!["fahrenheit", "celsius"].includes(units.temperature)) units.temperature = defaultPrefs.units.temperature;
  return {
    ...defaultPrefs,
    ...raw,
    notifications: { ...defaultPrefs.notifications, ...(raw.notifications ?? {}) },
    units,
    unitsAuto: raw.unitsAuto !== false,
  };
}

export type NotificationKey = keyof Prefs["notifications"];

export const notificationRows: { key: NotificationKey; title: string }[] = [
  { key: "replies", title: "Replies" },
  { key: "likes", title: "Likes and saves" },
  { key: "followers", title: "New followers" },
  { key: "nearby", title: "Nearby gems" },
  { key: "digest", title: "Weekly digest" },
];
