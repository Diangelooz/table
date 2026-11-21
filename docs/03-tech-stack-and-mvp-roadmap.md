# [TABLE] — recommended stack & MVP roadmap

**Recommendation in one line:** React Native (Expo) client, TypeScript API on Postgres, Mux for video, Mapbox for the map, PostHog for product analytics, Stripe Connect for creator money — ship the social loop in ~10 weeks, then add grocery/culture/challenges depth.

**Product posture:** viewer-first. The profile uses viewer tabs (Videos, Private, Reposts, Favorites, Likes), analytics lives in Inbox at 100+ followers, monetization unlocks at 1,000 followers + 18+, and there is no brand marketplace UI.

---

## 1. Stack at a glance

| Layer | Pick | Why | Swap if |
| --- | --- | --- | --- |
| Mobile app | **React Native + Expo (SDK 52+, New Architecture)** | One codebase, OTA updates, mature video/gesture/image stack; Expo prebuild handles the camera and Mapbox native modules | You need frame-perfect 120fps camera or heavy AR → native Swift/Kotlin |
| Language | **TypeScript** everywhere | Shared types between API, app, and admin; one hiring profile | — |
| API | **Fastify (Node 22) + Zod + OpenAPI**, deployed on Fly.io or Render | Simple, fast, typed validation; REST is easier to version for a mobile app than a tightly coupled RPC layer | You want zero servers → Supabase Edge Functions for MVP, migrate hot paths later |
| Database | **Postgres 16** (Supabase, Neon, or RDS) + **pgvector** later | Relational model fits attachments, moderation, money; FTS + trigram covers search at MVP scale | — |
| Cache / counters | **Redis** (Upstash) | Feed candidate caching, rate limits, hot counters, job queues | Skip until >10k DAU; Postgres can carry early traffic |
| Object storage | **S3-compatible** (R2 or S3) | Source uploads, avatars, recipe images, exports | — |
| Video | **Mux Video** | Direct uploads, HLS adaptive streaming, automatic captions, thumbnails, per-view analytics in one API; US$0.001/delivered min at 1080p basic after 100k free minutes | At very high volume, model **Cloudflare Stream** (US$1 per 1,000 min delivered, US$5 per 1,000 min stored) |
| Map | **Mapbox Maps SDK + Geocoding** | Custom warm map style, native RN SDK, clustering, offline, place search; 25k MAU free then ~US$4/1k MAU | Margin pressure → **MapLibre RN** with self-hosted OSM/Protomaps tiles |
| Search | **Postgres FTS + pg_trgm** at MVP | Good enough under ~100k videos; no extra system to operate | **Typesense** (cheap, typo-tolerant) or OpenSearch |
| Realtime | Postgres LISTEN/NOTIFY or Supabase Realtime for comments/likes; **not** a full CRDT layer | Social feed doesn't need collaborative editing | Live cooking/co-watch → LiveKit |
| Push | **Expo Push** (APNs/FCM) | One API for both platforms | — |
| Product analytics | **PostHog** + internal `analytics_daily` | Funnels, session replay on web, feature flags; personal analytics stay first-party | Amplitude if the org standardises on it |
| Error/APM | **Sentry** + OpenTelemetry traces | Video apps fail on device-specific playback; you need the device context | — |
| Moderation | **Hive** (or AWS Rekognition + OpenAI moderation) + human queue | Image/video/text classifiers with food-safety policy codes; humans decide removals | Build in-house only at scale |
| Payments | **Stripe Connect Express** | Creator KYC, 1099s, and direct payouts for view rewards and gifts. No marketplace splitting in v1 | — |
| Admin | **Next.js + shadcn/ui** internal tool | Report queue, spot corrections, culture editorial, challenge review | Retool for the first month |
| CI/CD | GitHub Actions + **EAS Build/Update** | Preview builds per PR, OTA for JS fixes | — |

### Why not the obvious alternatives

- **Firebase:** great push/auth, weak relational integrity for recipes, grocery merges, commissions, and moderation audits. You end up exporting to Postgres anyway.
- **A single "super app" BaaS for everything:** fast to start, but video egress, search relevance, and creator payouts each outgrow the bundle at different times.
- **Flutter:** excellent rendering, but the video/creator-tool ecosystem and the team's TypeScript leverage favour RN here.
- **Native from day one:** only worth it if the camera experience is the product moat. TABLE's moat is the food graph, not the shutter.

## 2. Architecture

```
┌────────────────────────────┐        ┌─────────────────────────────┐
│  React Native (Expo)       │        │  Next.js marketing + share  │
│  feed · create · map ·     │        │  landing pages (OG cards)   │
│  recipe · analytics        │        └──────────────┬──────────────┘
└─────────────┬──────────────┘                       │
              │ HTTPS / JSON (OpenAPI)               │
              ▼                                      ▼
       ┌──────────────────────────────────────────────────┐
       │  Fastify API  (auth, feed, social, recipes,      │
       │  spots, challenges, commerce, moderation)        │
       └───┬──────────┬──────────────┬─────────────┬──────┘
           │          │              │             │
           ▼          ▼              ▼             ▼
      Postgres     Redis         Mux API      Stripe Connect
      (+ FTS)      counters      uploads      payouts / KYC
           │       queues         webhooks
           ▼          │              │
     pgvector later   ▼              ▼
                 Workers (BullMQ): asset.ready → moderate → publish,
                 rollups, push fan-out, affiliate postbacks
           │
           ▼
      S3/R2 assets · Hive moderation · PostHog · Sentry
```

**Upload path:** app asks API for an upload URL → API creates a Mux direct upload and a `videos` row (`processing`) → app PUTs the file directly to Mux (resumable) → webhook flips to `ready` → moderation samples frames + caption → publish. Never proxy video bytes through the API.

**Feed path:** API builds a candidate set in SQL (follows, nearby, cuisine affinity, trending), caches the first page per user for ~60s, scores in app memory, returns 8–12 items with `playback_id`, poster, and pre-signed thumbnail URLs. Client prefetches the next 2 videos only — unbounded prefetch is how video apps burn their margin.

## 3. Video cost model (rough, verify against current pricing)

Assumptions: 10,000 DAU, 12 minutes watched/day each, 50,000 published videos averaging 60s, 1080p basic.

| Meter | Volume / month | Mux rate | Cost |
| --- | --- | --- | --- |
| Delivery | 10k × 12 × 30 = 3.6M min | $0.001/min after 100k free | ≈ **$3,500** |
| Storage | 50k min | $0.003/min/month | ≈ **$150** |
| Input | 5k new min | basic: free | $0 |
| **Total** | | | **≈ $3,650/mo** |

At the same volume, Cloudflare Stream's $1/1,000 delivered minutes is also ≈ $3,600, with cheaper storage at $5/1,000 stored minutes (≈$250). The differentiator is features and analytics, not price at this scale. Levers that matter more than vendor choice: cap prefetch, default to 720p on cellular, use shorter videos in the FYP, delete abandoned uploads, and set a per-user upload quota.

Sources: [Mux pricing](https://www.mux.com/docs/pricing/overview), [Mux direct uploads](https://www.mux.com/docs/api-reference/video/direct-uploads), [Cloudflare Stream pricing](https://developers.cloudflare.com/stream/pricing), [Mapbox pricing](https://www.mapbox.com/pricing).

## 4. MVP roadmap

Assumes a team of 4–5: 1 PM/designer, 2 mobile, 1 backend, 0.5 QA, plus creator ops from week 6.

### Phase 0 — Validate (weeks 1–2)

- Usability-test this prototype with 15–20 target users (home cooks, restaurant discoverers, creators).
- Decide the two riskiest product bets: (a) recipe cards as the differentiator vs. just another food feed; (b) local spots as a retention loop vs. a novelty tab.
- Lock the content taxonomy (cuisine, diet, allergen, price), the disclosure policy, and the food-safety rules.
- Recruit 30–50 seed creators in one city (Brooklyn/Queens) with a paid content sprint.
- **Exit:** 8/10 testers can complete "find a recipe, save it, build a grocery list" without help; 5 creators commit to weekly posts.

### Phase 1 — MVP: the social loop (weeks 3–10)

Scope, in build order:

1. Auth (Apple, Google, phone OTP), age gate, handles, basic profile.
2. Video upload → Mux direct upload → transcode → publish; moderation pre-check.
3. For You feed (recency + follows + cuisine affinity), Following, single-video page, prefetch discipline.
4. Likes, comments, saves, shares, follows; counters; comment moderation.
5. Recipe attach + recipe video page + recipe box + single-recipe grocery list.
6. Local Spots: map + list + filters (distance/price/cuisine/open now) + spot detail + save to list.
7. Search v1 (videos, creators, spots, recipes) on Postgres FTS.
8. Report flow, moderation queue, disclosure toggle, and Inbox with activity; personal analytics is gated at 100 followers.
9. Push notifications for follows, comments, replies.

**Exit criteria:** 500 activated users in one city, D7 ≥ 25%, ≥ 35% of sessions include a save, median time-to-first-recipe-save < 90s, report rate < 0.5% of videos, p95 feed start < 1.5s on LTE.

### Phase 2 — Depth: the eight sections (weeks 11–16)

- Grocery list merging across the box, aisle grouping, check-off, share/copy.
- Tutorials with chapters, difficulty, completion tracking, skill badges.
- Challenges v1: join, submit, review, leaderboard, one entry per week.
- Hacks and Food Culture as first-class browsable taxonomies with editorial context + creator spotlights.
- Reviews: star ratings, honest-review/verified-visit badges, spot review pages.
- Shop: product catalog, affiliate redirect with server-side click tracking, sponsored labels, creator commission reporting.
- Profile customization: avatar photo / 3-second video / GIF, banner color or image, pronouns, links, and server-enforced 7-day display-name / 30-day username cooldowns.
- Dark/light polish, accessibility pass (dynamic type, contrast, screen-reader labels), offline feed cache.

**Exit:** 5k MAU, D30 ≥ 15%, ≥ 20% of weekly actives save a spot, ≥ 10% open a grocery list, tutorial completion ≥ 30%, first affiliate revenue.

### Phase 3 — Monetization & scale (weeks 17–24)

- Creator monetization: 1,000-follower + 18+ enrollment, qualified-view rewards, viewer gifts, and Stripe Connect payout onboarding. No in-app brand marketplace in v1; sponsored labels stay for disclosed posts.
- Duets/stitches (with moderation for reused footage), share cards for spots and recipe lists.
- Ranking v2: learned save/completion model + embeddings for "more like this", experiment framework.
- Creator tools: drafts, scheduled posts, comment filters, collaboration tags.
- Localization (ES first), city expansion playbook, brand-safety reporting.
- Infrastructure: read replicas, CDN tuning, cost dashboards, on-call.

**Exit:** 25k MAU, affiliate revenue covers a meaningful share of video delivery cost, D30 ≥ 20%, creator payout NPS > 40.

### Explicitly out of scope for v1

Live streaming, DMs, in-app checkout/delivery, reservations, AR, web upload, multi-language captions, recommendation ML, tipping. Revisit each after the core loop retains.

## 5. Team, budget, metrics

**Team:** PM/designer, 2 RN engineers, 1 backend, 0.5 QA, 1 creator-ops lead (from week 6), fractional trust & safety reviewer.

**Monthly run-rate at MVP:** infra ≈ $500–900 (video is the swing factor), tooling ≈ $300 (Sentry, PostHog, Mapbox, Hive), content seeding $5–15k, total ≈ $6–19k excluding salaries.

**North-star:** weekly "cooked or visited" actions per active user (recipe saved + cooked, or spot saved + directions tapped).

**Supporting metrics:**

| Funnel | Metric | Target (week 10) |
| --- | --- | --- |
| Acquisition | install → first video watched | > 85% |
| Activation | first session → save or follow | > 45% |
| Engagement | videos/session, session length | 18+, 9 min |
| Content | creator weekly post retention | > 55% |
| Local | spot detail → save or directions | > 30% |
| Commerce | product tag CTR / affiliate conversion | > 4% / > 1.5% |
| Trust | reports per 1k videos, time to decision | < 5, < 24h |
| Retention | D1 / D7 / D30 | 45% / 25% / 15% |

## 6. Risks & mitigations

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Cold start / content density | A food feed with 200 videos feels empty | Launch one city + 50 seed creators; "Nearby" gives local density; editorial collections |
| Video egress cost | Margins disappear quietly | Prefetch caps, 720p on cellular, short-video bias, per-user quotas, monthly cost alarms |
| Food-safety misinformation | Legitimately dangerous (raw chicken, reheating) | Policy + human review for flagged videos, creator education, "not medical advice" framing, unsafe-handling reports |
| Allergen liability | A wrong tag can harm someone | Creator-declared labels, persistent "cannot guarantee allergen-free" notice, fast correction path |
| Location privacy | Precise coordinates can expose people | Coarse location by default, no public user location, spot coordinates rounded, clear consent |
| Undisclosed ads | FTC/ASA exposure and platform trust | Disclosure toggle required for tagged brands, automated caption/brand detection, removal policy |
| Review bombing / fake reviews | Kills the spots signal | Verified-visit weighting, rate limits, anomaly detection, report path |
| Creator churn | Supply is the product | Revenue share clarity, direct payouts, analytics that prove value, predictable payout timing |
| Map cost creep | MAU-based pricing scales with success | Budget guardrail; MapLibre escape hatch designed in from day one |

## 7. How this prototype maps to that plan

| Prototype element | Production equivalent |
| --- | --- |
| `localStorage` likes/saves/follows | `likes`, `saves`, `follows` tables + optimistic UI |
| Seeded `videos` with posters | Mux assets + `videos` rows + `video_tags` |
| Ken-burns stills + fake progress bar | `expo-video` / Mux player, HLS, preloading |
| Simulated location permission | `expo-location` with "approximate" option, city fallback |
| Hash router | React Navigation (native stack + bottom tabs) |
| CSS map with positioned pins | Mapbox RN `ShapeSource` + `SymbolLayer`/clustering |
| Seeded analytics numbers | `analytics_daily` rollups + Mux Data |
| Taste signals in `personalize.ts` | Real-time affinity features + `analytics_daily` (see data model §5) |
| Editable profile in `store.tsx` | `users` + `creator_profiles` + `profile_links`, with server-enforced handle cooldowns |
| Inbox eligibility gates | `creator_profiles.follower_count`, `age_verified_at`, `creator_monetization.status` |
| Toast-based moderation | Real report → queue → action → appeal audit trail |
| Local posts from Create | Upload → transcode → moderate → publish pipeline |

---

### Sources

- Mux pricing & capabilities — https://www.mux.com/docs/pricing/overview · https://www.mux.com/docs/api-reference/video/direct-uploads
- Cloudflare Stream pricing — https://developers.cloudflare.com/stream/pricing
- Mapbox pricing & RN SDK — https://www.mapbox.com/pricing · https://github.com/rnmapbox/maps
