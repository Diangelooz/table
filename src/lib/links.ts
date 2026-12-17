/**
 * Post links.
 *
 * The route lives after the hash so a static host serves index.html for every
 * post. `/post/<id>` would 404 on a plain static deploy.
 */

function env(name: "VITE_SHARE_BASE" | "VITE_POST_META_BASE"): string {
  const value = import.meta.env[name] as string | undefined;
  return (value ?? "").trim().replace(/\/+$/, "");
}

/** The app's own URL, used for the redirect behind a preview link. */
export function appBase(): string {
  const base = env("VITE_SHARE_BASE");
  if (base) return base;
  const { origin, pathname } = window.location;
  return `${origin}${pathname}`.replace(/\/+$/, "");
}

/** A link that opens the app on the post, without a preview card. */
export function inAppPostLink(id: string): string {
  return `${appBase()}/#/post/${id}`;
}

/**
 * Absolute link to one post, safe to paste anywhere.
 *
 * With VITE_POST_META_BASE set, the link points at the post-meta function so
 * chat apps can build a preview card. Without it, the link opens the app.
 */
export function postLink(id: string): string {
  const meta = env("VITE_POST_META_BASE");
  if (!meta) return inAppPostLink(id);
  return `${meta}?id=${encodeURIComponent(id)}&app=${encodeURIComponent(appBase())}`;
}

/** A link that opens one cook's profile inside the app. */
export function profileLink(id: string): string {
  return `${appBase()}/#/creator/${encodeURIComponent(id)}`;
}

/** Copy text to the clipboard. Returns false when the browser blocks it. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, and pages that are not on HTTPS, need the fallback.
    try {
      const field = document.createElement("textarea");
      field.value = text;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(field);
      return copied;
    } catch {
      return false;
    }
  }
}

/** Copy a post link. */
export async function copyPostLink(id: string): Promise<boolean> {
  return copyText(postLink(id));
}

export type ShareResult = "shared" | "copied" | "failed" | "cancelled";

/** Use the system share sheet when there is one, else copy the link. */
async function shareLink(url: string, title: string): Promise<ShareResult> {
  const nav = navigator as Navigator & {
    share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
  };

  if (typeof nav.share === "function") {
    try {
      await nav.share({ title, text: title, url });
      return "shared";
    } catch (error) {
      // The user closed the sheet. That is not a failure worth a warning.
      if (error instanceof DOMException && error.name === "AbortError") {
        return "cancelled";
      }
    }
  }

  return (await copyText(url)) ? "copied" : "failed";
}

/** Share a post link. */
export async function sharePost(id: string, title: string): Promise<ShareResult> {
  return shareLink(postLink(id), title);
}

/** Share a cook's profile link. */
export async function shareProfile(id: string, name: string): Promise<ShareResult> {
  return shareLink(profileLink(id), name);
}
