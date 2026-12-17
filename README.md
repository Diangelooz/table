# TABLE.

A mobile web app for food video. Record a clip, edit it in the app, post it, and see how it does. Swipe in hungry, leave with a recipe, a place to eat, or a technique you can use.

React 18 + TypeScript + Vite. Supabase for accounts, posts, follows, comments, notifications and post counters.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # typecheck + production build
```

## What works

- **Accounts.** Email and password, email confirmation, Google sign in, password reset. Profile photo, banner and 3 second avatar video go to Supabase Storage.
- **Feed.** For You, Following and Nearby. Likes, saves, comments, follows, reports. New posts from Supabase appear at the top.
- **Camera.** Real recording. Camera switch, torch, timer, review, take a photo.
- **Editor.** Trim, split, speed, crop, filters, text, music, voiceover, auto captions, transitions, cover frame. Export runs on the device.
- **Publish.** The clip and cover upload to Storage, a row goes into `posts`, and the post shows in the feed, profile and search.
- **Notifications.** In app activity for follows, comments and likes, with an unread badge on the Inbox tab. Web push through a service worker and the `send-push` Edge Function. Likes on one post within 20 minutes arrive as one push. Settings hold the push switches and quiet hours.
- **Analytics.** Views, likes, saves and comments for your posts, plus average watch time, the percent of viewers who finish a clip, and the change against last week. Ranges of 7 days, 30 days and all time, a daily view chart, and your top posts.
- **Safety.** Report a post from the share sheet. Three reports hide it until review. Cross-device blocks and mutes in Settings, muted words, and a report queue for admins.
- **Sharing.** Every post has a link that opens the app on that post. With the optional `post-meta` function and two env values, the link also shows a preview card.
- **Duets.** Answer a post with your own clip. The duet plays on its own page and links back to its parent. A post can turn duets off.
- **Search.** Real cooks and real posts, with recent searches per account. The signed out demo stays seeded.
- **Account.** Download your data as JSON, delete the account, and a birth year check at sign up.
- **Sections and extras.** Recipes, spots, tutorials, challenges, shop and culture pages run on seeded demo content.

## Supabase setup

1. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_VAPID_PUBLIC_KEY`.
2. Run the SQL files in `supabase/migrations` in order, in the Supabase SQL editor:
   - `0001_profiles.sql` (profiles, avatars bucket)
   - `0002_posts.sql` (posts, comments, follows, posts bucket)
   - `0003_settings.sql` (reports)
   - `0004_post_events.sql` (views, likes, saves, `post_stats`)
   - `0005_notifications.sql` (notifications, push subscriptions, Realtime)
   - `0006_followups.sql` (composer fields, blocks, mutes, duets, watch time, prefs, export)
3. Set the Auth site URL and add your preview and production URLs as redirect URLs.
4. Keep email confirmation on if you want confirmed addresses.

### Push notifications

Push needs keys, a deployed function, a webhook and the public key in the app.
See [SETUP.md](SETUP.md) for the steps in order, and for the test.

Push needs HTTPS and only works after the user allows it. On iPhone it needs
Add to Home Screen.

## Try this

1. **Create.** Tap `+`, allow the camera, record, and edit the clip. Try a voiceover, captions and a cover frame.
2. **Post.** Add a caption, a cuisine and a price, then Post. The clip is in the feed.
3. **Activity.** Follow a cook from their profile, comment on a post, and check Inbox.
4. **Analytics.** Open your own post, wait two seconds, then open Inbox, Creator tools, Analytics.
5. **Recipe page.** Tap the **Recipe** pill, change servings, check off ingredients, open the grocery list.
6. **Local.** Open the Local tab, toggle Map and List, filter by distance, price, cuisine and open now.
7. **Profile.** Edit your name, photo and banner. The five tabs are Videos, Private, Reposts, Favorites and Likes.

## Project map

```
src/
  App.tsx              shell, hash routing, bottom nav, unread badge
  router.ts            tiny hash router
  store.tsx            persisted state (session, likes, saves, follows, profile, posts, prefs)
  personalize.ts       taste signals and feed ranking
  data.ts              seeded creators, videos, recipes, spots, tutorials, challenges, shop
  settings.ts          notification switches and device prefs
  types.ts             shared domain types
  ui.tsx               icons, avatars, chips, sheets, headers, empty states
  sheets.tsx           share, report, location
  styles.css           design system and all screens
  lib/
    supabase.ts        client and env checks
    content.ts         posts, comments, follows
    profile.ts         profile reads and writes
    media.ts           image, avatar and post uploads
    analytics.ts       post events and counters
    notifications.ts   notification list, unread count, realtime hook
        push.ts             service worker, permission, subscription
    account.ts          export, delete, age check, push prefs
    safety.ts           blocks, mutes, reports
    rank.ts             ranking for real posts, not interested
    links.ts            post links and share
    upload.ts           upload queue with retry
    geo.ts             location and distance
    clip.ts            canvas and audio render for export
    reviewDraft.ts     review take kept in IndexedDB
    cameraIntent.ts    arms the camera for the + button
  editor/              ClipEditor, timeline, panels, captions, drafts
  screens/
    Auth.tsx           sign in, create account, reset password
    Feed.tsx           For You, Following, Nearby, comments, share
    RecipeVideo.tsx    video detail, recipe card, servings, grocery
    Spots.tsx          Local map, list, filters, spot detail
    Sections.tsx       content sections, product and culture detail
    Profile.tsx        profile tabs, saved rail, settings
    EditProfile.tsx    avatar, banner, name and handle cooldowns, bio, links
    Inbox.tsx          activity, new followers, creator tools
    Analytics.tsx      real post numbers, ranges, chart, top posts
    Create.tsx         pick, edit, review, publish, drafts
    Recorder.tsx       camera, review, voiceover, use this clip
        Search.tsx          real cooks and posts, recent queries
    PostPage.tsx        one post, comments, watch time, share
    Duet.tsx            duet hub for a post
    Reports.tsx         admin report queue
    Blocked.tsx         blocked accounts, muted accounts and words
    AgeGate.tsx         birth year check
    Settings.tsx       account, notifications, privacy, units, help
    Legal.tsx          terms, privacy, guidelines
public/
  sw.js                service worker for web push
  media/               images used by the seeded screens
supabase/
  migrations/          0001 to 0006
  functions/send-push/ Edge Function that sends web push
  functions/post-meta/ Edge Function that builds link previews
docs/                  user flows, data model, roadmap
```

## Limits

- **No video processing.** The file goes to Storage as recorded, up to 180 seconds and 100 MB. There is no transcode, and a broken upload must start again, though it retries three times on its own.
- **Counters are real, ranking is simple.** Views, likes, saves, shares and comments come from `post_events`. The order uses a readable score, not a model. Seeded videos still rank on local taste.
- **The composer saves the form.** Caption, cuisine, diets, recipe, product, brand, price, sponsored label, comments off, duets off, cover, clip and place all go into the post. Exact coordinates are missing, so Nearby uses the place name.
- **Moderation is a queue.** Three reports hide a post until an admin acts. Blocks and mutes are per account and filter the feed, comments and search. Nothing scans video or words.
- **Analytics is simple.** A view counts after 2 seconds on screen. Watch time counts while the clip plays. No traffic sources or cities.
- **Watch time needs one more read.** Average watch and finish percent come from `post_watch`, so they stay empty until people watch.
- **Seeded screens.** Spots, challenges, shop, culture, tutorials and the signed out feed are demo data.
- **Age check is a birth year.** It blocks under 13 and stores the year, not a date. Payouts and monetization are not real.
- **Push depends on setup.** No VAPID keys or no deployed function means the app says push is not set up. Quiet hours compare the UTC hour, so other zones are shifted.
- **Duets are linked posts.** They are not recorded side by side; the duet plays as its own clip.
