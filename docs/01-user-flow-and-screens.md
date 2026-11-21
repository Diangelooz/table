# [TABLE] — user flow & screen list

Working name: **TABLE**. A food-first short-video app: swipe in hungry, leave with a recipe, a place to eat, and a technique you can actually use.

> Prototype note: the clickable prototype covers the For You feed, recipe video page, Local Spots map, and the surrounding tabs/flows at prototype fidelity. Screens marked **Next** below are specified here but not built.

---

## 1. Product principles

1. **Viewer first.** The default app is for watching, saving, and going places. Creator tooling is quiet, gated, and never the front page.
2. **Every video leads somewhere.** A recipe card, a saved spot, a technique chapter, a product — never a dead end.
3. **Cookable beats beautiful.** Recipe cards, servings scaling, and grocery lists are first-class, not comments-section folklore.
4. **Local is the moat.** Location turns a global feed into "the truck behind the car wash, 1.8 km away."
5. **Credit the tradition.** Culture pages carry context written with creators, not marketing copy.
6. **Disclose everything.** Sponsored labels, honest-review badges, affiliate notes, and a report path on every surface.
7. **Personal, not creepy.** Approximate location by default; precise coordinates are never shown publicly.

## 2. Roles

| Role | What they need | Prototype |
| --- | --- | --- |
| Viewer / eater | Fast, addictive feed; save and share | ✓ |
| Home cook | Recipe cards, scaling, grocery list, cook mode | ✓ (cook mode is a stub) |
| Local explorer | Map, filters, save-to-list, directions | ✓ |
| Learner | Chaptered tutorials, difficulty, completion | ✓ (completion is a stub) |
| Competitor | Challenges, submission, leaderboard | ✓ |
| Poster | Upload, attach, private drafts, profile controls | ✓ |
| Monetized poster | Analytics at 100 followers, monetization at 1,000 + 18+ | ✓ (eligibility gates live) |
| Moderator | Report queue, food-safety policy, appeals | Specified only |

Brand marketplaces, brand deal inboxes, and creator-marketplace screens are **not part of this product direction**. Sponsorship labels remain for disclosed posts, and product links remain for viewer-facing shop content.

## 3. The core loop

```
        ┌──────────────────────────────────────────────────────┐
        │                                                      │
   Watch (For You) ──► Save / Like / Follow ──► Cook or Visit ──┤
        │                    │                      │          │
        │                    ▼                      ▼          │
        │              Recipe box            Spot list / review │
        │                    │                      │          │
        └──── Post your attempt (tag recipe/spot) ◄─┘──────────┘
                             │
                             ▼
                   Better recommendations
```

Three secondary loops hang off it:

- **Learn:** Tutorial → chapters → practice → completion badge → harder tutorials.
- **Compete:** Challenge → submit → leaderboard → prize/feature → more submissions.
- **Earn (gated):** Post → 100 followers unlocks Inbox analytics → 1,000 followers + 18+ unlocks monetization → qualified-view rewards and viewer gifts.

## 4. Seven end-to-end flows

There are **seven** flows. The count in earlier drafts said ten; that was wrong.

### A. First run (location is the one thing we ask)

1. App opens directly into **For You** — no sign-up wall. First 3 videos are prefetched; playback starts muted with captions.
2. **Location prompt** (bottom sheet over the feed):
   - *Allow location* → precise permission → feed re-ranks with "Nearby" and Local Spots unlocked.
   - *Enter a city* → manual fallback, approximate radius.
   - *Not now* → city-level default (Brooklyn, NY). The prompt is not shown again, but a persistent location button in the feed header and a Settings row remain.
3. Optional interest onboarding (Next): pick 3 cuisines, diet needs, skill level. Skippable.
4. Sign-up is deferred until a write action (like, save, comment, follow, post) — then Apple / Google / phone OTP.
5. First-run profile setup (optional): edit profile supports avatar photo / 3-second video / GIF, banner color or image, display name, username, share link, bio (200), pronouns, and links.

### B. Watch → cook → grocery → post

1. Feed card, kept deliberately bare: **creator avatar with a follow plus at the top of the action rail**, `@handle` with the **location beside it**, a one-line caption that grows a **chevron** when it overflows, cuisine/diet/price chips, compact attachment pills, and the sound.
2. Double-tap to like (heart burst), tap once to pause, swipe up for next, **swipe left for the creator's profile**.
3. **The feed reacts visibly:** liking/saving/following re-ranks the remaining queue and updates the "Tuned: …" chip. The current video is never yanked mid-watch.
4. Tap **Recipe card** → video detail with hero, servings stepper, ingredients, steps, creator note, allergens, grocery list.
5. **Save to recipe box** → toast; recipe and ingredients enter the box.
6. **Grocery list** → grouped by aisle, check off, copy, or merge into the box-wide list.
7. **Cook mode** → screen stays awake, steps go full screen, timers per step (Next).
8. After cooking, prompt: **"Post your version"** → Create with the recipe pre-attached, which feeds the FYP and any active challenge.

### C. Find somewhere to eat tonight

1. Local tab / feed location chip / a video's location pill → **Local Spots**.
2. Map view: pins sized/ranked by rating, "you are here" dot, carousel of spots below the map.
3. Filters: distance slider, price, cuisine, open now. **Open now** uses posted hours and is labeled as such (not live data).
4. Tap pin → preview card → **Details**.
5. Detail: address, hours, "known for" dishes, blurb, videos shot here, featured creator, save to my list, directions, report outdated info.
6. Saved spots appear in **Profile → Favorites → Spots** and can be shared as a list (Next).

### D. Learn a technique

1. Tutorials section (or a tutorial video in the feed).
2. Filter by difficulty, see skill + chapters before committing.
3. Video detail shows chapter list; tap a chapter to jump.
4. Completion tracked per tutorial; profile shows learned techniques and unlocks the next level (Next).

### E. Enter a challenge

1. Challenges section. Card shows hashtag, brief, prize, countdown, entries, leaderboard.
2. **Join** → hashtag is added to Create, entry allowance tracked.
3. **Submit entry** → pick clip, caption, confirm originality + food-safety + (if applicable) paid partnership.
4. Entry goes to review queue → appears on leaderboard; one entry per creator per week.

### F. Post a video → analytics → monetization

1. Bottom nav **+** → New post.
2. Select video (9:16, ≤ 3 min) → trim → cover frame.
3. Caption (220 chars) + hashtag suggestions.
4. Tags: cuisine, diet, price per serving, location.
5. Attach: recipe card, spot, product link (affiliate or sponsored).
6. Disclosure: paid-partnership toggle + brand name; comments and duet/stitch permissions.
7. Review screen → **Post** → reach test to a small cohort → For You. The post appears on **Profile → Videos**.
8. **Inbox → Analytics** (requires **100 followers**; private): views, likes, saves, profile visits, top videos. There is no analytics tab on the profile and no earnings data here.
9. At **1,000 followers** and an **18+ age check**, **Inbox → Monetization** unlocks: qualified-view rewards, viewer gifts, payout setup. There is **no brand deals tab or marketplace**; paid brand posts only exist as labeled sponsored videos.

### G. Trust & safety

1. Every video/comment/profile has **Report** in the share sheet or overflow.
2. Reasons: not food-related, spam/misleading, unsafe food handling, harassment/hate, copyright.
3. Report is anonymous; confirmation includes the 24-hour review SLA.
4. Posting requires accepting food-safety rules; repeat violations escalate: label → reach limit → removal → ban.
5. Sponsored content without disclosure is removed, not down-ranked.
6. Spot listings can be corrected ("closed / hours wrong"); corrections go to a listings queue.

## 5. Viewer-first account model

The profile is modeled on TikTok's viewer profile, not a creator CRM.

**Profile header:** banner (image or color), avatar (photo, 3-second video, or GIF), display name, verified state, username, pronouns, bio, location, up to five links, and a copyable `table.app/@username` link.

**Centered icon tabs:** video · lock · repost · bookmark · heart (accessible names: **Videos · Private · Reposts · Favorites · Likes**)

| Tab | Contains | Privacy |
| --- | --- | --- |
| Videos | Public posts and the viewer's own clips | Public |
| Private | Drafts and private posts | Only the owner |
| Reposts | Videos the viewer re-shared, original creator credited | Public |
| Favorites | A thin category rail: Posts, Playlists, Recipes, Spots, and Shop items, each with its count. Recipes holds the merged grocery list. | Private unless shared |
| Likes | Every liked video | **Private by default**, with an explicit "Make public" toggle |

**Gates:**

- **Analytics** lives only in **Inbox → Creator tools**, and only appears once the account has **100 followers**. It shows views, likes, saves, and profile visits — no earnings, no advertiser data.
- **Monetization** lives only in **Inbox**, and unlocks with **1,000 followers + age verification (18+)**. It pays for qualified views and viewer gifts; there is no brand marketplace in the app.

**Profile editing rules** (enforced in the prototype and specified for production):

| Field | Rule |
| --- | --- |
| Profile picture | Take photo/video, choose from library, or upload a file. Video up to **3 seconds**; GIFs allowed. |
| Profile banner | Color picker or uploaded **image only** (no video). |
| Display name | Can change **once every 7 days**. |
| Username | Can change **once every 30 days**; profile link updates automatically. |
| Profile link | `https://table.app/@username`, copyable. |
| Bio | **200 characters**. |
| Pronouns | Preset options plus custom. |
| Links | Up to **5** labeled links to other sites. |

## 6. Screen inventory

Status: **✓** built in prototype · **~** simplified · **Next** specified, not built.

| # | Screen | Route | Purpose | Key elements | Status |
| --- | --- | --- | --- | --- | --- |
| 0 | Sign in / Create account | gate | Enter the app | Email, password, show/hide, mode switch | ✓ |
| 1 | Location gate | overlay | Ask for location, once | Allow / city / skip, privacy note | ✓ |
| 2 | For You | `#/feed` | Personalized vertical feed | Vertical swipe; left swipe → creator profile; avatar + follow plus on the rail; location beside @handle; one-line caption + chevron; compact attachment pills; progress | ✓ |
| 3 | Following | `#/feed` (tab) | Only followed creators | Empty state, follow prompts | ✓ |
| 4 | Nearby | `#/feed` (tab) | Videos tied to close spots | Distance filter from saved spots | ✓ |
| 5 | For You taste panel | sheet | Show the personalization | Signals, cuisine bars, creators, re-rank, reset | ✓ |
| 6 | Comments | sheet | Discuss, ask for recipe | Creator badge, likes, replies, composer | ✓ |
| 7 | Share / report | sheet | Distribution + safety | Duet, stitch, copy, reason picker | ✓ |
| 8 | Recipe video page | `#/recipe/:videoId` | The bridge from watch to cook | Hero, servings stepper, ingredients, steps, allergens, grocery, related | ✓ |
| 9 | Grocery list sheet | sheet | Shop for one recipe | Aisle groups, check-off, copy | ✓ |
| 10 | Local Spots — map | `#/spots` | Decide by geography | Pins, preview card, filter chips, search area | ✓ |
| 11 | Local Spots — list | `#/spots` (toggle) | Scan by distance | Rows, open/closed, save | ✓ |
| 12 | Spot detail | `#/spot/:spotId` | Commit to going | Photo, hours, dishes, videos here, save, directions | ✓ |
| 13 | Spot filters | sheet | Narrow the map | Distance, price, cuisine, open now | ✓ |
| 14 | Local — search | `#/spots` | Find a dish or place nearby | Inline search, empty state | ✓ |
| 15 | Local — sections | `#/section/:key` | Browse recipes, tutorials, shop, culture | Section screens, deep links from videos and empty states | ✓ |
| 16 | Recipes | `#/section/recipes` | Cookable videos | Time/difficulty/diet filters, save to box | ✓ |
| 17 | Reviews & Mukbangs | `#/section/reviews` | Honest verdicts | Star ratings, honest-review badges, top rated | ✓ |
| 18 | Tutorials | `#/section/tutorials` | Technique library | Difficulty, chapters, skills | ✓ |
| 19 | Challenges | `#/section/challenges` | Compete | Leaderboard, join, submit, rules | ✓ |
| 20 | Hacks | `#/section/hacks` | Quick wins | Search, categories, watch | ✓ |
| 21 | Food Culture | `#/section/culture` | Browse traditions | Cuisine/country/region, context blurbs, creator spotlight | ✓ |
| 22 | Culture detail | `#/culture/:cultureId` | Context + videos | Hero, blurb, dishes, spotlight, related | ✓ |
| 23 | Shop | `#/section/shop` | Gear with disclosure | Sponsored/affiliate labels, product grid | ✓ |
| 24 | Product detail | `#/shop/:productId` | Understand the recommendation | Price, creator video, commission disclosure, wishlist | ✓ |
| 25 | Favorites — Posts | `#/profile` | Saved posts | Grid, privacy note | ✓ |
| 26 | Favorites — Playlists | `#/profile` | Collections | Playlist strip | ✓ |
| 27 | Favorites — Recipes | `#/profile` | Your cookbook | Recipe grid, grocery sheet with aisle groups | ✓ |
| 28 | Favorites — Spots & Shop | `#/profile` | Saved places and gear | Spot rows, product rows | ✓ |
| 29 | Profile — Videos | `#/profile` | Public identity | Banner, avatar media, pronouns, links, centered tabs, posts | ✓ |
| 30 | Profile — Private | `#/profile` | Drafts and private posts | Lock labels, owner-only note | ✓ |
| 31 | Profile — Reposts | `#/profile` | Re-shared videos | Original creator credited | ✓ |
| 32 | Profile — Favorites | `#/profile` | Saved collections | Thin category rail: Posts · Playlists · Recipes · Spots · Shop, with counts | ✓ |
| 33 | Profile — Likes | `#/profile` | Liked videos | Private by default, make-public toggle | ✓ |
| 34 | Creator profile | `#/creator/:creatorId` | Follow / browse | Bio, stats, videos, where they eat | ✓ |
| 35 | Edit profile | `#/edit-profile` | Customize identity | Avatar photo/3s video/GIF, banner color/image, 7/30-day cooldowns, bio 200, pronouns, links | ✓ |
| 36 | Inbox — messages | `#/inbox` | DMs and activity | DM list, message requests, activity & new followers card, creator tools | ✓ |
| 37 | Activity & new followers | `#/activity` | Who engaged | New followers, activity list, filter: verified accounts, 10k+ followers | ✓ |
| 38 | Message requests | `#/requests` | Unknown senders | One request each, accept/decline | ✓ |
| 39 | DM thread | `#/thread/:threadId` | Reply | Bubbles, composer | ✓ |
| 40 | Analytics | `#/analytics` | Private performance | Unlocks at **100 followers**; views/likes/saves/profile visits | ✓ |
| 41 | Monetization | `#/monetization` | Earn from videos | Unlocks at **1,000 followers + 18+**; qualified views, gifts, payouts | ✓ |
| 42 | Age verification | sheet | 18+ check for monetization | Date of birth, privacy note | ✓ |
| 43 | Settings | sheet | Control the app | Light/dark, location, notifications, safety | ✓ |
| 44 | Create — upload | `#/create` | Pick and trim | Media picker, preview, trim | ~ (trim simulated) |
| 45 | Create — details | `#/create` | Caption, tags, attach | Cuisine/diet/price, recipe/spot/product | ✓ |
| 46 | Create — review | `#/create` | Consent + disclosure | Sponsored label, permissions, publish | ✓ |
| 47 | Moderation center | `#/settings/moderation` | See reports & appeals | Queue, status, appeal | Next |
| 48 | Notifications | `#/notifications` | Pull people back | Replies, nearby spots | Next |
| 49 | Interest onboarding | overlay | Improve first feed | Cuisines, diets, skill | Next |
| 50 | Auth / verification | modal | Accounts, age, age-restricted content | Apple/Google/OTP, DOB, ID at payout only | Next |
| 51 | Live cooking | — | Not in MVP | — | Out of scope |

## 7. Navigation model

```
Launch   → Sign in / Create account → For You
Bottom nav: Home · Local · Create (+) · Inbox · Profile

Home     → For You / Following / Nearby → recipe detail → recipe box/grocery
           Top bar: location, tap "Tuned: …" for the taste panel, Local spots
Local    → map/list → spot detail · search · filters
           Section screens → recipes, tutorials, challenges, shop, culture
Create   → media → details → review → publish
Inbox    → direct messages · message requests · activity & new followers (filters)
           Creator tools: Analytics (100+) · Monetization (1,000 + 18+)
Profile  → Videos · Private · Reposts · Favorites (Posts · Playlists · Recipes · Spots · Shop) · Likes
           Edit profile · Settings
```

- Detail screens keep the bottom nav; Create and Edit profile hide it (focused flows with explicit close).
- Back is a single hash-history pop; every deep link opens the underlying screen with its sheet already open (e.g. `#/spot/s-birria`).
- All actions are local-first in the prototype: likes/saves/follows/grocery checks/profile edits persist in `localStorage` so a reviewer can leave and return.

## 8. Empty, loading and failure states

| Situation | Behaviour |
| --- | --- |
| Empty Following | "You're not following anyone yet" + Browse For You |
| Empty saved list | Explains what saving does + CTA to the relevant surface |
| No liked videos | Explains private-by-default likes + CTA to the feed |
| No search results | Suggests trending searches, keeps the query |
| Location denied | City-level content, chip reads "Set location", no repeated prompt |
| Closed spot | "Closed" + posted hours; never implies live status |
| Recipe missing | "No recipe attached" + ask in comments |
| Diet filter with no matches | Explains filters, one-tap clear |
| Analytics locked | Progress toward 100 followers, never a fake dashboard |
| Monetization locked | Checklist of followers + 18+ age check, no payout promise |
| Username taken | Inline error, keeps the rest of the form |
| Name/handle on cooldown | Disabled field with the exact date it unlocks |
| Report submitted | Confirmation with 24-hour SLA, no accusation of the creator |
| Video load failure | Poster + retry (Next) |
| Offline | Cached feed + "You're offline" banner (Next) |

## 9. Prototype vs production

The prototype intentionally fakes: video playback (stills with a slow push-in and a progress bar instead of real HLS), permissions (location is simulated), media capture (avatars are chosen from seeded photos), payments, and analytics numbers. Everything else — navigation, filters, saves, grocery aggregation, personalization re-ranking, profile editing with cooldowns, likes privacy, disclosure UI, and the eligibility gates — is working local state and can be clicked end to end.
