import { useEffect, useState } from "react";

export interface Route {
  name: string;
  id?: string;
  hash: string;
}

function parse(): Route {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [path] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  return { name: parts[0] || "feed", id: parts[1], hash: raw };
}

export function navigate(path: string) {
  const next = path.startsWith("#") ? path : `#/${path.replace(/^\//, "")}`;
  if (window.location.hash === next) return;
  window.location.hash = next;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parse);
  useEffect(() => {
    const onChange = () => {
      setRoute(parse());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onChange);
    if (!window.location.hash) window.location.hash = "#/feed";
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

export function goBack(fallback = "feed") {
  if (window.history.length > 1) {
    window.history.back();
  } else {
    navigate(fallback);
  }
}
