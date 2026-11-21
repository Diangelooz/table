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

export type Theme = "dark" | "light";
export type LocationStatus = "unknown" | "granted" | "denied";
export type AvatarKind = "image" | "video" | "gif";

export interface LocationState {
  status: LocationStatus;
  label: string;
  radiusKm: number;
}

export interface MyPost {
  id: string;
  poster: string;
  caption: string;
  cuisine: string;
  diets: string[];
  recipeId?: string;
  spotId?: string;
  productId?: string;
  sponsored: boolean;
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

function defaults(): Persisted {
  return {
    theme: "dark",
    location: { status: "unknown", label: "Brooklyn, NY", radiusKm: 5 },
    profile: { ...defaultProfile, links: defaultProfile.links.map((l) => ({ ...l })) },
    liked: {},
    savedVideos: {},
    recipeBox: { "r-kfc": true },
    savedSpots: { "s-truck": true, "s-birria": true },
    following: { "c-maya": true, "c-ines": true },
    joined: {},
    checked: {},
    myPosts: [],
  };
}

function load(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem("table.prototype.v1");
    if (!raw) return defaults();
    const parsed = JSON.parse(raw) as Partial<Persisted>;
    const base = defaults();
    return {
      ...base,
      ...parsed,
      profile: { ...base.profile, ...(parsed.profile ?? {}) },
      location: { ...base.location, ...(parsed.location ?? {}) },
    };
  } catch {
    return defaults();
  }
}

interface Store {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  location: LocationState;
  useMyLocation: () => void;
  skipLocation: () => void;
  setCity: (city: string) => void;
  setRadius: (km: number) => void;
  profile: ProfileState;
  updateProfile: (patch: Partial<ProfileState>) => void;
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
  signedIn: boolean;
  signIn: (name?: string) => void;
  signOut: () => void;
  toast: (msg: string) => void;
  toastMsg: string | null;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persisted>(load);
  const [signedIn, setSignedIn] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* prototype: storage may be unavailable */
    }
  }, [state]);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToastMsg(null), 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const flip = useCallback(
    (field: "liked" | "savedVideos" | "recipeBox" | "savedSpots" | "following" | "joined" | "checked") =>
      (id: string) => {
        setState((s) => ({ ...s, [field]: { ...s[field], [id]: !s[field][id] } }));
      },
    []
  );

  const value = useMemo<Store>(
    () => ({
      theme: state.theme,
      setTheme: (t) => setState((s) => ({ ...s, theme: t })),
      toggleTheme: () => setState((s) => ({ ...s, theme: s.theme === "dark" ? "light" : "dark" })),
      location: state.location,
      useMyLocation: () => {
        setState((s) => ({
          ...s,
          location: { status: "granted", label: "Williamsburg, Brooklyn", radiusKm: 5 },
        }));
        toast("Location on — showing spots within 5 km");
      },
      skipLocation: () => {
        setState((s) => ({ ...s, location: { ...s.location, status: "denied" } }));
        toast("Using Brooklyn, NY — you can change this any time");
      },
      setCity: (city) => {
        setState((s) => ({
          ...s,
          location: { status: "granted", label: city, radiusKm: s.location.radiusKm },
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
      toggleFollow: flip("following"),
      toggleJoin: flip("joined"),
      toggleChecked: flip("checked"),
      clearChecked: () => setState((s) => ({ ...s, checked: {} })),
      resetTaste: () =>
        setState((s) => ({ ...s, liked: {}, following: {} })),
      myPosts: state.myPosts,
      publish: (post) => setState((s) => ({ ...s, myPosts: [post, ...s.myPosts] })),
      signedIn,
      signIn: (name) => {
        setSignedIn(true);
        if (name) {
          const handle = name
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ".")
            .replace(/^\.+|\.+$/g, "")
            .slice(0, 24);
          setState((s) => ({
            ...s,
            profile: {
              ...s.profile,
              displayName: name,
              username: handle || s.profile.username,
            },
          }));
        }
      },
      signOut: () => setSignedIn(false),
      toast,
      toastMsg,
    }),
    [state, toast, toastMsg, flip, signedIn]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
