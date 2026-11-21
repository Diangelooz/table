# TABLE.

A mobile-first, food-first short-video app prototype. Swipe in hungry, leave with a recipe, a place to eat, or a technique you can use.

Built as a clickable prototype of the For You feed, the recipe video page, and the Local Spots map — plus the surrounding tabs, saved collections, viewer profile, and inbox.

![Feed](public/media/kfc.jpg)

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # typecheck + production build
```

React 18 + TypeScript + Vite. No UI framework — a small design system in `src/styles.css`, images in `public/media`.

## Try this

The app opens signed out. Sign in with any valid email and a 6+ character password, or create an account — the name you enter becomes your display name. The Apple, Facebook and Google buttons run the same simulated sign-in. Sign out from **Profile → Settings**.

1. **Location** — the first sheet asks where you are. Pick *Allow location* to see Local Spots re-rank, or enter a city.
2. **For You** — swipe/scroll vertically, double-tap to like (heart burst), single-tap to pause, **swipe left for the creator's profile**. The creator's avatar and follow plus sit at the top of the right rail, the location sits beside `@handle`, and a long caption collapses to one line with a chevron to expand it. The feed is **live-personalized**: liking, saving or following re-ranks the next videos and updates the "Tuned: …" chip. Tap the chip to open **Your For You** and see the actual signals.
3. **Recipe page** — tap the **Recipe** pill on the Korean chicken video. Change servings and watch quantities scale, check off ingredients, open **Grocery list**, save to the recipe box.
4. **Local** — the Local tab, the storefront pin in the Home header, or a video's location pill. Toggle **Map/List**, filter by distance/price/cuisine/open now, tap a pin, save a place, open its detail.
5. **Profile** — five centered icon tabs: video, lock, repost, bookmark, heart (Videos, Private, Reposts, Favorites, Likes). Likes are private by default with a "Make public" toggle. **Favorites** opens a thin category rail — Posts, Playlists, Recipes, Spots, Shop — with counts and the merged grocery list inside Recipes. **Edit profile** supports avatar photo / 3-second video / GIF, banner color picker or image, display name (7-day cooldown), username (30-day cooldown), copyable profile link, bio (200), pronouns, and links.
6. **Inbox** (bottom tab) — direct messages, **message requests** from people you don't follow back, and **Activity & new followers**. Activity has a top-right filter for **verified accounts** and **10k+ followers**. **Creator tools** holds **Analytics** (unlocks at 100 followers) and **Monetization** (1,000 followers + 18+ age verification). Verify your age in the sheet to turn monetization on.
7. **Create** — bottom `+`: choose a clip, caption it, tag cuisine/diet/price, attach a recipe/spot/product, toggle a paid partnership, publish. Your post appears at the top of For You and in Profile.

Everything persists in `localStorage` — likes, saves, follows, grocery checks, theme, location, posts, likes privacy and profile edits.

Also worth clicking: the report flow (share → Report), comments, the recipe box/merged grocery list in **Profile → Favorites → Recipes**, the leaderboard and submission flow in **Challenges**, the sponsored/affiliate labels in **Shop**, and **Only you can see your likes** in Profile → Likes.

## Deliverables

- [User flow & screen list](docs/01-user-flow-and-screens.md) — roles, core loop, **seven** end-to-end flows, 51-screen inventory, viewer-first account model
- [Data model](docs/02-data-model.md) — entities, ERD, Postgres DDL, indexes, feed-ranking inputs, privacy
- [Tech stack & MVP roadmap](docs/03-tech-stack-and-mvp-roadmap.md) — recommended stack, architecture, video cost model, 24-week plan, risks

## Project map

```
src/
  App.tsx              shell, hash routing, bottom nav, toasts
  router.ts            tiny hash router
  store.tsx            persisted state (likes, saves, follows, profile, gates, theme, posts)
  personalize.ts       taste signals and feed ranking
  data.ts              seeded creators, videos, recipes, spots, tutorials, challenges, culture, shop
  types.ts             shared domain types
  ui.tsx               icons, avatars, chips, sheets, headers, empty states
  sheets.tsx           share/report, location gate, location picker
  styles.css           design system + all screens
  screens/
    Auth.tsx           sign in / create account gate
    Feed.tsx           For You / Following / Nearby, personalization panel, comments
    RecipeVideo.tsx    video detail, recipe card, servings, grocery
    Spots.tsx          Local map + list + filters + spot detail
    Sections.tsx       8 content sections + product/culture detail
    Profile.tsx        viewer profile tabs, saved category rail, likes privacy, settings
    EditProfile.tsx    avatar media, banner, name/handle cooldowns, bio, pronouns, links
    Inbox.tsx          DMs, message requests, activity filters, analytics (100+), monetization (1k+ & 18+), age check
    Create.tsx         upload, tags, attachments, disclosure, publish
docs/                  the three written deliverables
```

## Prototype limitations

- **Video is faked.** Stills with a slow push-in, a simulated progress bar, and pause/play — no streaming, no audio. Production uses Mux HLS or `expo-video`.
- **Location is simulated.** No device permission or geolocation; granting sets a demo location.
- **Media capture is simulated.** Avatars and banners are picked from seeded images; no camera, GIF encoder, or real 3-second clip.
- **Age verification is a date check**, not an ID check; payouts are not implemented.
- **No backend.** All state is local; seeding is static; uploads are not processed.
- **Analytics, monetization numbers, and search results are seeded**, though filters, saves, personalization and eligibility gates work for real.
- **Not built:** real authentication (email sign-in and the Apple/Facebook/Google buttons are simulated), notifications list, moderation center, camera recording, and real trim.
