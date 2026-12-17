// Link preview cards for a single post.
//
// The app is served as static files with hash routes, so a shared link cannot
// carry its own meta tags. This function returns a tiny HTML page with the
// Open Graph tags for one post, then sends the visitor into the app.
//
// Use it as the share link base:  https://<ref>.supabase.co/functions/v1/post-meta?id=<post-id>
//
// Deploy from the dashboard (Via Editor) or with:
//   npx supabase functions deploy post-meta --no-verify-jwt
// Set APP_URL to the public app URL, so the redirect lands in the right place.

import { createClient } from "npm:@supabase/supabase-js@2";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function clip(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function page(title: string, body: string, head = ""): Response {
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${head}
<style>
  body { margin: 0; font-family: system-ui, sans-serif; background: #111; color: #f5f1ea;
         display: grid; place-items: center; min-height: 100vh; text-align: center; padding: 24px; }
  a { color: #ff7a1a; }
</style>
</head>
<body>${body}</body>
</html>`,
    {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        // Short cache: a post can be edited, and a preview is cheap to rebuild.
        "Cache-Control": "public, max-age=300",
      },
    }
  );
}

Deno.serve(async (request) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  const requestedApp = url.searchParams.get("app") ?? "";
  const allowedApp = Deno.env.get("APP_URL") ?? "";
  const app = (allowedApp || requestedApp).replace(/\/+$/, "");

  if (!UUID.test(id)) {
    return page("Post not found", "<p>This post is not available.</p>");
  }

  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const projectUrl = Deno.env.get("SUPABASE_URL") ?? "";
  if (!key || !projectUrl) {
    return page("Post not found", "<p>This post is not available.</p>");
  }

  const supabase = createClient(projectUrl, key, {
    auth: { persistSession: false },
  });

  const { data } = await supabase
    .from("posts")
    .select(
      "id, caption, poster_url, media_url, hidden, profiles!posts_author_id_fkey(handle, display_name)"
    )
    .eq("id", id)
    .maybeSingle();

  if (!data || data.hidden) {
    return page("Post not found", "<p>This post is not available.</p>");
  }

  const row = data as Record<string, unknown>;
  const profile = (Array.isArray(row.profiles) ? row.profiles[0] : row.profiles) as
    | { handle?: string; display_name?: string }
    | null;
  const handle = profile?.handle || "cook";
  const caption = String(row.caption ?? "");
  const image = String(row.poster_url ?? row.media_url ?? "");
  const title = `@${handle} on TABLE`;
  const description = caption || "A food video on TABLE.";
  const target = `${app || requestedApp || "https://table.app"}/#/post/${id}`;

  const head = [
    `<meta property="og:type" content="video.other">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(clip(description, 160))}">`,
    image ? `<meta property="og:image" content="${escapeHtml(image)}">` : "",
    `<meta property="og:url" content="${escapeHtml(target)}">`,
    `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">`,
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(clip(description, 160))}">`,
    image ? `<meta name="twitter:image" content="${escapeHtml(image)}">` : "",
    `<meta http-equiv="refresh" content="0;url=${escapeHtml(target)}">`,
  ]
    .filter(Boolean)
    .join("\n");

  const body = `
<p>${image ? `<img src="${escapeHtml(image)}" alt="" style="max-width:min(360px,90vw);border-radius:16px">` : ""}</p>
<p>${escapeHtml(clip(description, 160))}</p>
<p><a href="${escapeHtml(target)}">Open the post in TABLE</a></p>
<script>location.replace(${JSON.stringify(target)}.replace(/&/g,"&amp;"));</script>`;

  return page(title, body, head);
});
