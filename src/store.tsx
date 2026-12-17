import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { fetchProfile, saveProfileRow, type ProfileRow } from "./lib/profile";
import { fetchFollowingIds, setFollow } from "./lib/content";
import { isUserId } from "./lib/safety";
import { coordsLabel, locate, type Coords } from "./lib/geo";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { defaultPrefs, normalizePrefs, type Prefs } from "./settings";
import { unitsForCountry } from "./units";

export type Theme = "dark" | "light";
export type LocationStatus = "unknown" | "granted" | "denied";
export type AvatarKind = "image" | "video" | "gif";

export interface LocationState {
  status: LocationStatus;
  label: string;
  radiusKm: number;
  /** Set only by the browser's location API, cleared when a city is typed. */
  coords: Coords | null;
}

export interface MyPost {
  id: string;
  poster: string;
  caption: string;
  /** Place the creator tagged on the post, or empty for no location. */
  locationLabel?: string;
  cuisine: string;
  diets: string[];
  recipeId?: string;
  spotId?: string;
  productId?: string;
  sponsored: boolean;
}

/** A post kept on this device until the creator posts or deletes it. */
export interface MyDraft {
  id: string;
  poster: string;
  caption: string;
  cuisine: string;
  createdAt: number;
}

export interface ProfileLink {
  id: string;
  label: string;
  url: string;
}

export interface ProfileState {
  displayName: string;
  username: string;
  bio: string;
  pronouns: string;
  links: ProfileLink[];
  avatarPoster: string | null;
  avatarKind: AvatarKind;
  bannerColor: string;
  bannerImage: string | null;
  displayNameUpdatedAt: number | null;
  usernameUpdatedAt: number | null;
  likesPublic: boolean;
  followers: number;
  ageVerified: boolean;
  birthYear: number | null;
}

interface Persisted {
  theme: Theme;
  location: LocationState;
  profile: ProfileState;
  liked: Record<string, boolean>;
  savedVideos: Record<string, boolean>;
  recipeBox: Record<string, boolean>;
  savedSpots: Record<string, boolean>;
  following: Record<string, boolean>;
  joined: Record<string, boolean>;
  checked: Record<string, boolean>;
  myPosts: MyPost[];
  drafts: MyDraft[];
  prefs: Prefs;
  blocked: Record<string, boolean>;
  muted: Record<string, boolean>;
  /** Set once the prototype's seeded saves have been stripped. */
  seededSavedCleared?: boolean;
}

export interface AuthResult {
  error?: string;
  needsVerification?: boolean;
}

const STORAGE_KEY = "table.prototype.v2";

const defaultProfile: ProfileState = {
  displayName: "Dara Osei",
  username: "dara.cooks",
  bio: "Home cook, loud eater. Testing every recipe so you don't waste a Sunday.",
  pronouns: "she/her",
  links: [{ id: "link-1", label: "Recipe box", url: "https://table.app/@dara.cooks" }],
  avatarPoster: null,
  avatarKind: "image",
  bannerColor: "#ff7a1a",
  bannerImage: null,
  displayNameUpdatedAt: null,
  usernameUpdatedAt: null,
  likesPublic: false,
  followers: 12400,
  ageVerified: false,
  birthYear: null,
};

/** Neutral profile shown while a real Supabase row is still loading. */
function blankProfile(seedName = ""): ProfileState {
  return {
    displayName: seedName,
    username: handleFromName(seedName),
    bio: "",
    pronouns: "",
    links: [],
    avatarPoster: null,
    avatarKind: "image",
    bannerColor: defaultProfile.bannerColor,
    bannerImage: null,
    displayNameUpdatedAt: null,
    usernameUpdatedAt: null,
    likesPublic: false,
    followers: 0,
    ageVerified: false,
    birthYear: null,
  };
}

function metadataName(metadata?: Record<string, unknown>): string {
  for (const key of ["display_name", "full_name", "name"]) {
    const value = metadata?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function defaults(): Persisted {
  return {
    theme: "dark",
    location: { status: "unknown", label: "Brooklyn, NY", radiusKm: 5, coords: null },
    profile: { ...defaultProfile, links: defaultProfile.links.map((l) => ({ ...l })) },
    liked: {},
    savedVideos: {},
    recipeBox: {},
    savedSpots: {},
    following: { "c-maya": true, "c-ines": true },
    joined: {},
    checked: {},
    myPosts: [],
    drafts: [],
    prefs: defaultPrefs,
    blocked: {},
    muted: {},
    seededSavedCleared: false,
  };
}

function dropIds(map: Record<string, boolean>, ids: string[]): Record<string, boolean> {
  const next = { ...map };
  for (const id of ids) delete next[id];
  return next;
}

function load(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem("table.prototype.v1");
    if (!raw) return defaults();
    const parsed = JSON.parse(raw) as Partial<Persisted>;
    const base = defaults();
    const profile: ProfileState = { ...base.profile, ...(parsed.profile ?? {}) };

    // Blob URLs only live for the current tab; never restore a broken avatar.
    if (profile.avatarPoster?.startsWith("blob:")) {
      profile.avatarPoster = null;
      profile.avatarKind = "image";
    }
    if (profile.bannerImage?.startsWith("blob:")) {
      profile.bannerImage = null;
    }

    const state: Persisted = {
      ...base,
      ...parsed,
      profile,
      prefs: normalizePrefs(parsed.prefs),
      blocked: parsed.blocked ?? {},
      muted: parsed.muted ?? {},
      location: { ...base.location, ...(parsed.location ?? {}), coords: parsed.location?.coords ?? null },
    };

    // One-time cleanup: the prototype seeded a recipe, two spots and three shop
    // items into every account. Strip those exact ids once, saves made after
    // this point are never touched.
    if (!parsed.seededSavedCleared) {
      state.recipeBox = dropIds(state.recipeBox, ["r-kfc"]);
      state.savedSpots = dropIds(state.savedSpots, ["s-truck", "s-birria"]);
      state.seededSavedCleared = true;
    }

    return state;
  } catch {
    return defaults();
  }
}

function handleFromName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 24);
}

function mergeProfile(previous: ProfileState, row: ProfileRow): ProfileState {
  return {
    ...previous,
    displayName: row.display_name?.trim() || previous.displayName,
    username: row.handle?.trim() || previous.username,
    bio: row.bio ?? "",
    pronouns: row.pronouns ?? "",
    links: Array.isArray(row.links)
      ? row.links.filter(
          (link): link is ProfileLink =>
            Boolean(link && typeof link.id === "string" && typeof link.label === "string" && typeof link.url === "string")
        )
      : [],
    avatarPoster: row.avatar_url,
    avatarKind: row.avatar_kind ?? "image",
    bannerColor: row.banner_color || previous.bannerColor,
    bannerImage: row.banner_url,
    likesPublic: row.likes_public ?? false,
    followers: row.followers ?? 0,
    displayNameUpdatedAt: row.display_name_updated_at
      ? Date.parse(row.display_name_updated_at)
      : previous.displayNameUpdatedAt,
    usernameUpdatedAt: row.username_updated_at
      ? Date.parse(row.username_updated_at)
      : previous.usernameUpdatedAt,
  };
}

interface Store {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  location: LocationState;
  locating: boolean;
  /** Resolves with an explanation when location could not be read. */
  useMyLocation: () => Promise<string | null>;
  skipLocation: () => void;
  setCity: (city: string) => void;
  setRadius: (km: number) => void;
  profile: ProfileState;
  updateProfile: (patch: Partial<ProfileState>) => void;
  saveProfile: (patch: Partial<ProfileState>) => Promise<{ error?: string; applied?: boolean }>;
  verifyAge: (birthDate: string) => { ok: boolean; reason?: string };
  liked: Record<string, boolean>;
  savedVideos: Record<string, boolean>;
  recipeBox: Record<string, boolean>;
  savedSpots: Record<string, boolean>;
  following: Record<string, boolean>;
  joined: Record<string, boolean>;
  checked: Record<string, boolean>;
  toggleLike: (id: string) => void;
  toggleSavedVideo: (id: string) => void;
  toggleRecipe: (id: string) => void;
  toggleSpot: (id: string) => void;
  toggleFollow: (id: string) => void;
  toggleJoin: (id: string) => void;
  toggleChecked: (id: string) => void;
  clearChecked: () => void;
  resetTaste: () => void;
  myPosts: MyPost[];
  publish: (post: MyPost) => void;
  drafts: MyDraft[];
  saveDraft: (draft: MyDraft) => void;
  deleteDraft: (id: string) => void;
  signedIn: boolean;
  authReady: boolean;
  authConfigured: boolean;
  passwordRecovery: boolean;
  userId: string | null;
  authEmail: string | null;
  signInWithEmail: (email: string, password: string) => Promise<AuthResult>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  resendVerification: (email: string) => Promise<AuthResult>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (password: string) => Promise<AuthResult>;
  demoSignIn: (name?: string) => void;
  signOut: () => Promise<void>;
  /** Ends the session on every device. */
  signOutEverywhere: () => Promise<void>;
  deleteAccount: () => Promise<AuthResult>;
  authEmailConfirmed: boolean;
  prefs: Prefs;
  setPrefs: (patch: Partial<Prefs>) => void;
  blocked: Record<string, boolean>;
  muted: Record<string, boolean>;
  /** Set the local flag to match the database, without a round trip. */
  setBlocked: (id: string, value: boolean) => void;
  setMuted: (id: string, value: boolean) => void;
  toast: (msg: string, action?: ToastAction) => void;
  toastMsg: string | null;
  /** Undo button shown inside the toast, cleared with it. */
  toastAction: ToastAction | null;
  dismissToast: () => void;
}

export interface ToastAction {
  label: string;
  run: () => void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persisted>(load);
  const [session, setSession] = useState<Session | null>(null);
  const [demoSignedIn, setDemoSignedIn] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<ToastAction | null>(null);
  const [locating, setLocating] = useState(false);
  const timer = useRef<number | null>(null);
  // Bumped per request so a slow reply cannot overwrite a newer one.
  const locateToken = useRef(0);
  // Which user's profile row is already in state, so auth events do not refetch it.
  const hydratedUser = useRef<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage may be unavailable or full */
    }
  }, [state]);

  const toast = useCallback((msg: string, action?: ToastAction) => {
    setToastMsg(msg);
    setToastAction(action ?? null);
    if (timer.current) window.clearTimeout(timer.current);
    // A toast with a button stays a little longer, so the tap is possible.
    timer.current = window.setTimeout(
      () => {
        setToastMsg(null);
        setToastAction(null);
      },
      action ? 4200 : 2800
    );
  }, []);

  const dismissToast = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    setToastMsg(null);
    setToastAction(null);
  }, []);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const useMyLocation = useCallback(async (): Promise<string | null> => {
    const token = locateToken.current + 1;
    locateToken.current = token;
    setLocating(true);

    try {
      const found = await locate();
      if (locateToken.current !== token) return null;

      const shown = found.label ?? coordsLabel(found.coords);
      const regional = unitsForCountry(found.country);
      setState((s) => ({
        ...s,
        location: { ...s.location, status: "granted", label: shown, coords: found.coords },
        // Only while the person hasn't picked units themselves.
        prefs: regional && s.prefs.unitsAuto ? { ...s.prefs, units: regional } : s.prefs,
      }));
      toast(
        found.approximate
          ? `Approximate area: ${shown}.`
          : `Location on, around ${shown}`
      );
      return null;
    } catch (error) {
      if (locateToken.current !== token) return null;
      // Keep the previous status so the first-run screen stays put and can show
      // the reason plus the manual city field. The caller renders this inline,
      // so it is not also toasted.
      return error instanceof Error ? error.message : "Location is unavailable right now.";
    } finally {
      if (locateToken.current === token) setLocating(false);
    }
  }, [toast]);

  const applyRow = useCallback((row: ProfileRow) => {
    setState((s) => ({ ...s, profile: mergeProfile(s.profile, row) }));
  }, []);

  const resetProfile = useCallback(() => {
    setState((s) => ({
      ...s,
      profile: { ...defaultProfile, links: defaultProfile.links.map((l) => ({ ...l })) },
    }));
  }, []);

  const hydrateProfile = useCallback(
    async (user: Session["user"]) => {
      if (!supabase) return;
      if (hydratedUser.current === user.id) return;
      hydratedUser.current = user.id;

      // Swap the demo persona for a neutral, real-looking profile before the
      // request goes out, so the prototype name never flashes for a real user.
      const seedName = metadataName(user.user_metadata) || user.email?.split("@")[0]?.trim() || "Cook";
      setState((s) => ({
        ...s,
        profile: {
          ...blankProfile(seedName),
          ageVerified: s.profile.ageVerified,
          birthYear: s.profile.birthYear,
        },
      }));

      const first = await fetchProfile(user.id);
      if (hydratedUser.current !== user.id) return;
      if (first.error) {
        // Leave the seeded name in place but allow a later auth event to retry.
        hydratedUser.current = null;
        return;
      }
      if (first.row) {
        applyRow(first.row);
        return;
      }

      // The signup trigger can land a beat after the session event.
      await new Promise((resolve) => window.setTimeout(resolve, 700));
      if (hydratedUser.current !== user.id) return;
      const second = await fetchProfile(user.id);
      if (hydratedUser.current !== user.id) return;
      if (second.row) applyRow(second.row);
      else if (second.error) hydratedUser.current = null;
    },
    [applyRow]
  );

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let active = true;

    const handleSession = (event: string, nextSession: Session | null) => {
      if (!active) return;
      setSession(nextSession);
      setAuthReady(true);

      if (event === "SIGNED_OUT") {
        hydratedUser.current = null;
        setPasswordRecovery(false);
        resetProfile();
        return;
      }
      if (event === "PASSWORD_RECOVERY") setPasswordRecovery(true);
      if (nextSession && event !== "TOKEN_REFRESHED") {
        void hydrateProfile(nextSession.user);
      }
    };

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      // Defer: the client holds its auth lock while notifying listeners, so
      // calling other auth-backed methods here can deadlock.
      window.setTimeout(() => handleSession(event, nextSession), 0);
    });

    // Safety net in case INITIAL_SESSION never arrives.
    supabase.auth.getSession().then(({ data }) => {
      window.setTimeout(() => {
        if (!active || !data.session) return;
        handleSession("INITIAL_SESSION", data.session);
      }, 0);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [hydrateProfile, resetProfile]);

  // Following is a real relationship once someone signs in: load it from the
  // follows table so a second device shows the same list instead of the demo's.
  const sessionUserId = session?.user.id ?? null;
  useEffect(() => {
    if (!supabase || !sessionUserId) return;
    let active = true;

    void fetchFollowingIds(sessionUserId).then(({ ids }) => {
      if (!active) return;
      setState((s) => ({
        ...s,
        following: Object.fromEntries(ids.map((id) => [id, true])),
      }));
    });

    return () => {
      active = false;
    };
  }, [sessionUserId]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!supabase) return { error: "Supabase is not configured." };

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        if (error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message)) {
          // Same verification screen as signup, so the user can resend the link.
          return { needsVerification: true };
        }
        return { error: error.message };
      }

      // The auth listener picks up the new session and hydrates the profile.
      return {};
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string): Promise<AuthResult> => {
      if (!supabase) return { error: "Supabase is not configured." };

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { display_name: name.trim() },
          emailRedirectTo: `${window.location.origin}/`,
        },
      });

      if (error) return { error: error.message };

      // Supabase returns a user with no identities when the email already has an
      // account, so "check your email" would be a dead end for that person.
      if (!data.session && Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
        return { error: "That email already has an account. Sign in instead." };
      }

      return { needsVerification: !data.session };
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthResult> => {
    if (!supabase) return { error: "Supabase is not configured." };

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/` },
    });

    return error ? { error: error.message } : {};
  }, []);

  const resendVerification = useCallback(async (email: string): Promise<AuthResult> => {
    if (!supabase) return { error: "Supabase is not configured." };

    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/` },
    });

    return error ? { error: error.message } : {};
  }, []);

  const requestPasswordReset = useCallback(async (email: string): Promise<AuthResult> => {
    if (!supabase) return { error: "Supabase is not configured." };

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/`,
    });

    return error ? { error: error.message } : {};
  }, []);

  const updatePassword = useCallback(async (password: string): Promise<AuthResult> => {
    if (!supabase) return { error: "Supabase is not configured." };

    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: error.message };

    setPasswordRecovery(false);
    return {};
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    hydratedUser.current = null;
    setSession(null);
    setDemoSignedIn(false);
    setPasswordRecovery(false);
    resetProfile();
  }, [resetProfile]);

  const signOutEverywhere = useCallback(async () => {
    if (supabase) {
      const { error } = await supabase.auth.signOut({ scope: "global" });
      if (error) toast(error.message);
    }
    hydratedUser.current = null;
    setSession(null);
    setDemoSignedIn(false);
    setPasswordRecovery(false);
    resetProfile();
  }, [resetProfile, toast]);

  const deleteAccount = useCallback(async (): Promise<AuthResult> => {
    if (!supabase) return { error:       "No account to delete here." };

    const { error } = await supabase.rpc("delete_my_account");
    if (error) {
      if (/does not exist|schema cache|could not find/i.test(error.message)) {
        return {
          error:       "Run the 0003_settings migration, then try again.",
        };
      }
      return { error: error.message };
    }

    hydratedUser.current = null;
    setSession(null);
    setDemoSignedIn(false);
    setPasswordRecovery(false);
    resetProfile();
    return {};
  }, [resetProfile]);

  const demoSignIn = useCallback((name?: string) => {
    setDemoSignedIn(true);
    if (name) {
      setState((s) => ({
        ...s,
        profile: {
          ...s.profile,
          displayName: name,
          username: handleFromName(name) || s.profile.username,
        },
      }));
    }
  }, []);

  const saveProfile = useCallback(
    async (patch: Partial<ProfileState>): Promise<{ error?: string; applied?: boolean }> => {
      if (!supabase || !session) return {};

      // Timestamps, followers and ids are server-managed; never send them.
      const remote: Record<string, unknown> = {};
      if (patch.displayName !== undefined) remote.display_name = patch.displayName;
      if (patch.username !== undefined) remote.handle = patch.username;
      if (patch.bio !== undefined) remote.bio = patch.bio;
      if (patch.pronouns !== undefined) remote.pronouns = patch.pronouns;
      if (patch.links !== undefined) remote.links = patch.links;
      if (patch.avatarPoster !== undefined) remote.avatar_url = patch.avatarPoster;
      if (patch.avatarKind !== undefined) remote.avatar_kind = patch.avatarKind;
      if (patch.bannerColor !== undefined) remote.banner_color = patch.bannerColor;
      if (patch.bannerImage !== undefined) remote.banner_url = patch.bannerImage;
      if (patch.likesPublic !== undefined) remote.likes_public = patch.likesPublic;

      if (Object.keys(remote).length === 0) return {};

      const { row, error } = await saveProfileRow(session.user.id, remote);
      if (error) {
        if (/duplicate key|unique constraint|profiles_handle_key/i.test(error)) {
          return { error: "That username is already taken." };
        }
        if (/permission denied|row-level security/i.test(error)) {
          return {
            error:
              "Run the 0001_profiles migration, then try again.",
          };
        }
        if (/JSON object requested|0 rows|no rows/i.test(error)) {
          return { error: "Your profile didn't save. Reload and try again." };
        }
        return { error };
      }
      if (!row) return { error: "Your profile didn't save. Reload and try again." };

      applyRow(row);
      return { applied: true };
    },
    [session, applyRow]
  );

  const flip = useCallback(
    (field: "liked" | "savedVideos" | "recipeBox" | "savedSpots" | "following" | "joined" | "checked") =>
      (id: string) => {
        setState((s) => ({ ...s, [field]: { ...s[field], [id]: !s[field][id] } }));
      },
    []
  );

  const signedIn = isSupabaseConfigured ? Boolean(session) : demoSignedIn;

  const value = useMemo<Store>(
    () => ({
      theme: state.theme,
      setTheme: (t) => setState((s) => ({ ...s, theme: t })),
      toggleTheme: () => setState((s) => ({ ...s, theme: s.theme === "dark" ? "light" : "dark" })),
      location: state.location,
      locating,
      useMyLocation,
      skipLocation: () => {
        setState((s) => ({ ...s, location: { ...s.location, status: "denied", coords: null } }));
        toast(`Using ${state.location.label}. Change it in Settings.`);
      },
      setCity: (city) => {
        setState((s) => ({
          ...s,
          location: { ...s.location, status: "granted", label: city, coords: null },
        }));
        toast(`Location set to ${city}`);
      },
      setRadius: (km) => setState((s) => ({ ...s, location: { ...s.location, radiusKm: km } })),
      profile: state.profile,
      updateProfile: (patch) =>
        setState((s) => {
          const now = Date.now();
          const next: ProfileState = { ...s.profile, ...patch };
          if (patch.displayName && patch.displayName !== s.profile.displayName) {
            next.displayNameUpdatedAt = now;
          }
          if (patch.username && patch.username !== s.profile.username) {
            next.usernameUpdatedAt = now;
          }
          return { ...s, profile: next };
        }),
      saveProfile,
      verifyAge: (birthDate) => {
        const dob = new Date(birthDate);
        if (!birthDate || Number.isNaN(dob.getTime())) {
          return { ok: false, reason: "Enter a valid date of birth" };
        }
        const now = new Date();
        let age = now.getFullYear() - dob.getFullYear();
        const monthDiff = now.getMonth() - dob.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) age -= 1;
        if (age < 18) return { ok: false, reason: "You must be 18 or older to monetize" };
        if (age > 110) return { ok: false, reason: "Enter a valid date of birth" };
        setState((s) => ({
          ...s,
          profile: { ...s.profile, ageVerified: true, birthYear: dob.getFullYear() },
        }));
        return { ok: true };
      },
      liked: state.liked,
      savedVideos: state.savedVideos,
      recipeBox: state.recipeBox,
      savedSpots: state.savedSpots,
      following: state.following,
      joined: state.joined,
      checked: state.checked,
      toggleLike: flip("liked"),
      toggleSavedVideo: flip("savedVideos"),
      toggleRecipe: flip("recipeBox"),
      toggleSpot: flip("savedSpots"),
      toggleFollow: (id: string) => {
        const willFollow = !state.following[id];
        setState((s) => ({ ...s, following: { ...s.following, [id]: willFollow } }));
        // A seeded demo cook has no account, so there is no row to write.
        if (!supabase || !sessionUserId || !isUserId(id)) return;

        // Optimistic, then undone with a toast if the row did not stick.
        void setFollow(sessionUserId, id, willFollow).then((result) => {
          if (!result.error) return;
          setState((s) => ({ ...s, following: { ...s.following, [id]: !willFollow } }));
          toast(result.error);
        });
      },
      toggleJoin: flip("joined"),
      toggleChecked: flip("checked"),
      clearChecked: () => setState((s) => ({ ...s, checked: {} })),
      resetTaste: () => setState((s) => ({ ...s, liked: {}, following: {} })),
      myPosts: state.myPosts,
      publish: (post) => setState((s) => ({ ...s, myPosts: [post, ...s.myPosts] })),
      drafts: state.drafts,
      saveDraft: (draft) => setState((s) => ({ ...s, drafts: [draft, ...s.drafts] })),
      deleteDraft: (id) => setState((s) => ({ ...s, drafts: s.drafts.filter((d) => d.id !== id) })),
      signedIn,
      authReady,
      authConfigured: isSupabaseConfigured,
      passwordRecovery,
      userId: session?.user.id ?? null,
      authEmail: session?.user.email ?? null,
      authEmailConfirmed: Boolean(session?.user.email_confirmed_at),
      prefs: state.prefs,
      setPrefs: (patch) => setState((s) => ({ ...s, prefs: normalizePrefs({ ...s.prefs, ...patch }) })),
      blocked: state.blocked,
      muted: state.muted,
      setBlocked: (id, value) =>
        setState((s) => ({ ...s, blocked: { ...s.blocked, [id]: value } })),
      setMuted: (id, value) =>
        setState((s) => ({ ...s, muted: { ...s.muted, [id]: value } })),
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      resendVerification,
      requestPasswordReset,
      updatePassword,
      demoSignIn,
      signOut,
      signOutEverywhere,
      deleteAccount,
      toast,
      toastMsg,
      toastAction,
      dismissToast,
    }),
    [
      state,
      toast,
      toastMsg,
      toastAction,
      dismissToast,
      flip,
      signedIn,
      authReady,
      sessionUserId,
      passwordRecovery,
      session,
      locating,
      useMyLocation,
      saveProfile,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      resendVerification,
      requestPasswordReset,
      updatePassword,
      demoSignIn,
      signOut,
      signOutEverywhere,
      deleteAccount,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
