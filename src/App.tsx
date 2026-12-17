import { useEffect, useState } from "react";
import { loadNotifyPrefs } from "./lib/account";
import { navigate, useRoute } from "./router";
import { armCamera } from "./lib/cameraIntent";
import { useNotifications } from "./lib/notifications";
import { StoreProvider, useStore } from "./store";
import type { IconName } from "./ui";
import { Icon } from "./ui";
import { LocationGate } from "./sheets";
import Auth from "./screens/Auth";
import Feed from "./screens/Feed";
import Spots from "./screens/Spots";
import RecipeVideo from "./screens/RecipeVideo";
import Profile, { CreatorScreen } from "./screens/Profile";
import Create from "./screens/Create";
import Inbox, { ActivityScreen, MonetizationScreen } from "./screens/Inbox";
import AnalyticsScreen from "./screens/Analytics";
import EditProfile from "./screens/EditProfile";
import Search from "./screens/Search";
import Settings from "./screens/Settings";
import Legal from "./screens/Legal";
import PostPage from "./screens/PostPage";
import Duet from "./screens/Duet";
import Reports from "./screens/Reports";
import Blocked from "./screens/Blocked";
import AgeGate from "./screens/AgeGate";
import { CultureDetail, ProductScreen, SectionScreen } from "./screens/Sections";

const navItems: { key: string; label: string; icon: IconName; path: string }[] = [
  { key: "home", label: "Home", icon: "home", path: "feed" },
  { key: "local", label: "Local", icon: "storefront", path: "spots" },
  { key: "create", label: "Create", icon: "plus", path: "create" },
  { key: "inbox", label: "Inbox", icon: "bell", path: "inbox" },
  { key: "profile", label: "Profile", icon: "user", path: "profile" },
];

function Shell() {
  const route = useRoute();
  const { theme, signedIn, authReady, passwordRecovery, prefs, userId, authConfigured } =
    useStore();
  const { unread } = useNotifications();
  // null means "still checking". A failed read must never lock a user out.
  const [ageOk, setAgeOk] = useState<boolean | null>(null);

  useEffect(() => {
    if (!signedIn || !userId || !authConfigured) {
      setAgeOk(true);
      return;
    }
    let active = true;
    void loadNotifyPrefs(userId).then(({ ageChecked, error }) => {
      if (!active) return;
      setAgeOk(Boolean(error) || ageChecked);
    });
    return () => {
      active = false;
    };
  }, [signedIn, userId, authConfigured]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.motion = prefs.reduceMotion ? "reduced" : "default";
    document.documentElement.dataset.text = prefs.largeText ? "large" : "default";
  }, [prefs.reduceMotion, prefs.largeText]);

  if (!authReady) {
    return (
      <div className="app auth-app">
        <div className="auth-loading">
          <span className="spinner" />
          <span>Checking your session…</span>
        </div>
      </div>
    );
  }

  if (signedIn && !passwordRecovery && ageOk === false) {
    return (
      <div className="app auth-app">
        <AgeGate onDone={() => setAgeOk(true)} />
      </div>
    );
  }

  if (!signedIn || passwordRecovery) {
    return (
      <div className="app auth-app">
        <Auth />
        <ToastBar />
      </div>
    );
  }

  const hideNav =
    route.name === "create" ||
    route.name === "edit-profile" ||
    route.name === "search" ||
    route.name === "settings" ||
    route.name === "legal" ||
    route.name === "post" ||
    route.name === "duet" ||
    route.name === "reports" ||
    route.name === "safety";

  const activeKey = (() => {
    switch (route.name) {
      case "feed":
      case "recipe":
      case "post":
      case "duet":
        return "home";
      case "discover":
      case "spots":
      case "spot":
      case "section":
      case "shop":
      case "culture":
        return "local";
      case "inbox":
      case "activity":
      case "analytics":
      case "monetization":
        return "inbox";
      case "profile":
      case "creator":
      case "settings":
      case "legal":
      case "reports":
      case "safety":
        return "profile";
      default:
        return "";
    }
  })();

  const screen = (() => {
    switch (route.name) {
      case "feed":
        return <Feed />;
      case "discover":
      case "spots":
        return <Spots />;
      case "spot":
        return <Spots focusId={route.id} />;
      case "recipe":
        return <RecipeVideo id={route.id ?? "v-kfc"} />;
      case "post":
        return <PostPage id={route.id ?? ""} />;
      case "duet":
        return <Duet id={route.id ?? ""} />;
      case "reports":
        return <Reports />;
      case "safety":
        return <Blocked />;
      case "profile":
        return <Profile />;
      case "settings":
        return <Settings section={route.id} />;
      case "legal":
        return <Legal id={route.id} />;
      case "inbox":
        return <Inbox />;
      case "activity":
        return <ActivityScreen />;
      case "analytics":
        return <AnalyticsScreen />;
      case "monetization":
        return <MonetizationScreen />;
      case "edit-profile":
        return <EditProfile />;
      case "search":
        return <Search />;
      case "creator":
        return <CreatorScreen id={route.id ?? "c-maya"} />;
      case "create":
        return <Create />;
      case "section":
        return <SectionScreen section={route.id ?? "recipes"} />;
      case "shop":
        return route.id ? <ProductScreen id={route.id} /> : <SectionScreen section="shop" />;
      case "culture":
        return <CultureDetail id={route.id ?? "cu-oaxaca"} />;
      default:
        return <Feed />;
    }
  })();

  return (
    <div className="app" data-route={route.name}>
      <main className={`app-main${hideNav ? " no-nav" : ""}`}>{screen}</main>

      {!hideNav && (
        <nav className="bottom-nav" aria-label="Main">
          {navItems.map((item) =>
            item.key === "create" ? (
              <button
                key={item.key}
                className="nav-create"
                onClick={() => {
                  // Only this + button opens the camera.
                  armCamera();
                  navigate("create");
                }}
                aria-label="Create"
              >
                <span>
                  <Icon name="plus" size={24} strokeWidth={2.2} />
                </span>
                <small>{item.label}</small>
              </button>
            ) : (
              <button
                key={item.key}
                className={`nav-item${activeKey === item.key ? " active" : ""}`}
                onClick={() => navigate(item.path)}
                aria-current={activeKey === item.key ? "page" : undefined}
              >
                {item.key === "inbox" && unread > 0 && (
                  <span className="nav-badge" aria-label={`${unread} new`}>
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
                <Icon
                  name={item.icon}
                  size={22}
                  filled={activeKey === item.key && item.key !== "home" && item.key !== "local" && item.key !== "inbox"}
                />
                <small>{item.label}</small>
              </button>
            )
          )}
        </nav>
      )}

      <LocationGate />
      <ToastBar />
    </div>
  );
}

/** The toast, with an optional Undo button. */
function ToastBar() {
  const { toastMsg, toastAction, dismissToast } = useStore();
  if (!toastMsg) return null;

  return (
    <div className="toast" role="status">
      <span>{toastMsg}</span>
      {toastAction && (
        <button
          className="toast-action"
          onClick={() => {
            const run = toastAction.run;
            dismissToast();
            run();
          }}
        >
          {toastAction.label}
        </button>
      )}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
