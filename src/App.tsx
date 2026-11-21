import { useEffect } from "react";
import { navigate, useRoute } from "./router";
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
import Inbox, {
  ActivityScreen,
  AnalyticsScreen,
  MessageRequests,
  MonetizationScreen,
  ThreadScreen,
} from "./screens/Inbox";
import EditProfile from "./screens/EditProfile";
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
  const { theme, toastMsg, signedIn } = useStore();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  if (!signedIn) {
    return (
      <div className="app auth-app">
        <Auth />
        {toastMsg && (
          <div className="toast" role="status">
            {toastMsg}
          </div>
        )}
      </div>
    );
  }

  const hideNav = route.name === "create" || route.name === "edit-profile" || route.name === "thread";

  const activeKey = (() => {
    switch (route.name) {
      case "feed":
      case "recipe":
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
      case "requests":
      case "thread":
      case "analytics":
      case "monetization":
        return "inbox";
      case "profile":
      case "creator":
      case "settings":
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
      case "profile":
        return <Profile />;
      case "settings":
        return <Profile openSettings />;
      case "inbox":
        return <Inbox />;
      case "activity":
        return <ActivityScreen />;
      case "requests":
        return <MessageRequests />;
      case "thread":
        return <ThreadScreen id={route.id ?? "t-maya"} />;
      case "analytics":
        return <AnalyticsScreen />;
      case "monetization":
        return <MonetizationScreen />;
      case "edit-profile":
        return <EditProfile />;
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
              <button key={item.key} className="nav-create" onClick={() => navigate("create")} aria-label="Create">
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
      {toastMsg && (
        <div className="toast" role="status">
          {toastMsg}
        </div>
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
