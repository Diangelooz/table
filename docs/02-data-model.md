# [TABLE] — data model

Postgres-first. Everything is relational except the event stream and media blobs. IDs are UUIDs (short, URL-safe), timestamps are `timestamptz`, money is integer cents, coordinates are `double precision` and never exposed at full precision in public payloads.

---

## 1. Modeling principles

1. **Video is the spine.** Likes, comments, saves, recipe cards, spots, products, challenges, and analytics all hang off `videos`.
2. **Attachments are explicit join rows, not JSON.** A video can attach one recipe, one spot, and multiple products; each becomes a real foreign key with its own analytics.
3. **Counters are denormalized but rebuildable.** `like_count`, `save_count`, etc. live on the row for feed reads; a nightly job reconciles against the event/source tables.
4. **Moderation is a first-class state machine**, not a boolean. Every UGC row has `status` + `visibility` + `report_count`.
5. **Location is layered.** A spot has precise coordinates; the API returns rounded coordinates (≈100 m) and a neighborhood label. A user's device location is never stored server-side beyond a coarse last-known city unless they explicitly save a place.
6. **Culture is curated data, versioned.** Blurbs carry an editor, sources, and a "reviewed at" date so corrections are auditable.

## 2. Relationship map

```mermaid
erDiagram
    USER ||--o| CREATOR_PROFILE : has
    USER ||--o{ VIDEO : posts
    USER ||--o{ FOLLOW : follows
    USER ||--o{ LIKE : gives
    USER ||--o{ SAVE : makes
    USER ||--o{ COMMENT : writes
    USER ||--o{ SPOT_SAVE : saves
    USER ||--o{ RECIPE_SAVE : saves
    USER ||--o{ CHALLENGE_ENTRY : submits
    USER ||--o{ REPORT : files

    VIDEO ||--o{ LIKE : receives
    VIDEO ||--o{ COMMENT : receives
    VIDEO ||--o{ SAVE : receives
    VIDEO ||--o{ VIDEO_PRODUCT : tags
    VIDEO }o--o| RECIPE : attaches
    VIDEO }o--o| SPOT : tags
    VIDEO }o--o| TUTORIAL : teaches
    VIDEO }o--o| CULTURE : belongs_to
    VIDEO }o--o| CHALLENGE : enters

    RECIPE ||--o{ INGREDIENT : contains
    RECIPE ||--o{ RECIPE_STEP : contains
    RECIPE ||--o{ RECIPE_SAVE : saved_as

    SPOT ||--o{ SPOT_SAVE : saved_as
    SPOT ||--o{ REVIEW : reviewed_by
    SPOT }o--o| VIDEO : featured_in

    TUTORIAL ||--o{ TUTORIAL_CHAPTER : contains
    TUTORIAL ||--o{ TUTORIAL_COMPLETION : completed_by

    CHALLENGE ||--o{ CHALLENGE_ENTRY : has
    CHALLENGE_ENTRY ||--o{ ENTRY_METRIC : tracks

    PRODUCT ||--o{ VIDEO_PRODUCT : tagged_in
    PRODUCT ||--o{ AFFILIATE_CLICK : earns

    BRAND ||--o{ SPONSORSHIP : offers
    SPONSORSHIP ||--o{ DEAL_APPLICATION : receives
    SPONSORSHIP ||--o| VIDEO : disclosed_on

    USER ||--o{ REPORT : files
    REPORT }o--o| MODERATION_ACTION : resolves_to
```

## 3. Core entities

### Identity & social

| Entity | Fields (essential) | Notes |
| --- | --- | --- |
| `users` | id, handle (unique), display_name, pronouns, email, phone, dob, avatar_media_id, avatar_kind (image/video/gif), banner_color, banner_image_url, bio, home_city, locale, likes_visibility (private/public), display_name_changed_at, username_changed_at, created_at, status | `status`: active / limited / suspended / deleted. Age gate at sign-up. Display names lock for 7 days, handles for 30 — enforced server-side. |
| `creator_profiles` | user_id (PK), verified_at, verification_kind, follower_count, following_count, total_saves, age_verified_at, monetization_status, payout_account_id | Created on first upload. Verification for payouts is separate from the checkmark. `monetization_status`: none / age_verified / enrolled / paused. |
| `follows` | follower_id, creator_id, created_at | PK (follower, creator). No self-follow. |
| `blocks` | blocker_id, blocked_id, created_at | Hides both directions and suppresses comments. |
| `devices` | id, user_id, push_token, platform, app_version, last_seen_at | For Expo push + debugging. |
| `user_settings` | user_id, theme, location_precision, notification_prefs (jsonb), diet_prefs, allergen_avoids | Diet prefs also drive filtering. |
| `profile_links` | id, user_id, label, url, position, created_at | Max 5; https only; rendered in profile order. |
| `handle_changes` | id, user_id, field (display_name/username), old_value, new_value, changed_at | Audit trail for cooldowns and impersonation disputes. |
| `creator_monetization` | creator_id (PK), status, age_verified_at, followers_at_enrollment, enrolled_at, payout_account_id | Product gates: analytics at 100 followers; enrollment at 1,000 followers + verified 18+. |

### Video

```sql
create table videos (
  id                uuid primary key,
  creator_id        uuid not null references users(id),
  caption           text not null check (char_length(caption) <= 220),
  status            text not null default 'processing', -- processing|ready|failed|removed
  visibility        text not null default 'public',     -- public|unlisted|private|removed
  moderation_state  text not null default 'pending',    -- pending|approved|limited|rejected
  mux_asset_id      text unique,
  mux_playback_id   text,
  poster_url        text,
  duration_seconds  numeric(6,2),
  aspect_ratio      text default '9:16',
  captions_status   text default 'pending',
  cuisine           text,
  price_level       smallint check (price_level between 1 and 4),
  kind              text not null default 'reel',        -- reel|recipe|review|tutorial|hack|culture|shop|challenge
  location_label    text,
  location_point    geography(point, 4326),
  sound_name        text,
  is_sponsored      boolean not null default false,
  sponsor_brand_id  uuid references brands(id),
  allow_comments    boolean not null default true,
  allow_duets       boolean not null default true,
  like_count        integer not null default 0,
  comment_count     integer not null default 0,
  save_count        integer not null default 0,
  share_count       integer not null default 0,
  view_count        bigint not null default 0,
  published_at      timestamptz,
  created_at        timestamptz not null default now()
);
```

| Entity | Fields | Notes |
| --- | --- | --- |
| `video_tags` | video_id, tag, kind (`cuisine`/`diet`/`allergen`/`hashtag`/`technique`) | Diet/allergen tags drive filters and warnings. |
| `video_products` | video_id, product_id, disclosed (`sponsored`/`affiliate`/`organic`), position_seconds, created_at | **Disclosure lives here**, not in a caption string. |
| `likes` | user_id, video_id, created_at | PK (user, video). |
| `saves` | user_id, video_id, collection_id, created_at | Collection defaults to "All saves". |
| `shares` | id, user_id, video_id, channel, created_at | Channel: dm/copy/duet/stitch/external. |
| `comments` | id, video_id, user_id, parent_id, body, like_count, status, created_at | Max depth 2 for MVP. Soft-delete keeps threads readable. |
| `comment_likes` | user_id, comment_id | |
| `views` | id, video_id, user_id (nullable), session_id, watched_ms, completed, source, created_at | Raw events retained 30–90 days; aggregates kept. |
| `duets` | source_video_id, reply_video_id, kind (`duet`/`stitch`), created_at | |
| `video_chapters` | video_id, at_seconds, label | Anchor points for tutorials and recipe steps. |

### Recipes & grocery

| Entity | Fields | Notes |
| --- | --- | --- |
| `recipes` | id, video_id, creator_id, title, servings_base, prep_min, cook_min, difficulty, cuisine, note, status | One recipe per video at MVP. |
| `ingredients` | id, recipe_id, position, qty numeric, unit, item, aisle, note, is_optional | `qty null` means "to taste". |
| `recipe_steps` | id, recipe_id, position, body, timer_seconds, chapter_at_seconds | |
| `recipe_saves` | user_id, recipe_id, created_at | |
| `grocery_lists` | id, user_id, name, created_at | One default list; more later. |
| `grocery_items` | id, list_id, ingredient_id, qty, unit, checked, added_from_recipe_id | Merged at read time or by a job; keeps provenance. |

### Local spots

| Entity | Fields | Notes |
| --- | --- | --- |
| `spots` | id, name, kind (restaurant/truck/gem/stall/bakery/wine_bar), cuisine, price_level, address, neighborhood, city, country, point geography, hours jsonb, open_now_source, phone, website, blurb, status, created_by | Hours are posted, not live. `open_now` is derived and labeled as posted hours. |
| `spot_hours` | spot_id, day_of_week, opens, closes, is_closed | jsonb acceptable in v1; table if we add holiday hours. |
| `spot_saves` | user_id, spot_id, list_id, created_at | Lists are named collections. |
| `spot_dishes` | spot_id, name, note, price_cents | Powers "known for". |
| `reviews` | id, spot_id, user_id, video_id, rating (1–5), body, visit_verified, honest_review, created_at | `visit_verified` = receipt/geo proof; `honest_review` = paid for the meal. |
| `spot_corrections` | spot_id, user_id, kind (closed/hours/address/other), note, status | Feeds listings moderation. |

### Learning, challenges, culture

| Entity | Fields | Notes |
| --- | --- | --- |
| `tutorials` | id, video_id, title, skill, difficulty, status | |
| `tutorial_chapters` | id, tutorial_id, at_seconds, label | |
| `tutorial_completions` | user_id, tutorial_id, completed_at, chapters_watched | Drives badges. |
| `challenges` | id, hashtag (unique), title, brief, prize, opens_at, ends_at, status, max_entries_per_user, cover_url | |
| `challenge_entries` | id, challenge_id, video_id, user_id, caption, status (`submitted`/`approved`/`rejected`), rank, created_at | Unique (challenge, user, week) for entry allowance. |
| `cultures` | id, name, country, region, blurb, sources jsonb, reviewed_by, reviewed_at, cover_url | Editorially versioned. |
| `culture_creators` | culture_id, creator_id, role (`spotlight`/`contributor`) | |
| `culture_dishes` | culture_id, name, note | |

### Commerce & monetization

| Entity | Fields | Notes |
| --- | --- | --- |
| `products` | id, brand_id, name, category, price_cents, currency, image_url, affiliate_url, commission_bps, sponsored_available, status | |
| `brands` | id, name, logo_url, contact, status | |
| `affiliate_clicks` | id, product_id, video_id, user_id, clicked_at, converted_at, order_value_cents, payout_cents | Server-side redirect only; never trust the client for revenue. |
| `sponsorships` | id, brand_id, title, category, budget_min_cents, budget_max_cents, deliverables, apply_by, status | |
| `deal_applications` | id, sponsorship_id, creator_id, pitch, status, created_at | |
| `deal_contracts` | id, sponsorship_id, creator_id, amount_cents, deliverables, signed_at, paid_at, video_id | `video_id` links the disclosed post. |
| `payouts` | id, creator_id, period_start, period_end, gross_cents, fee_cents, net_cents, status, paid_at | Stripe Connect transfer id. |

**No marketplace in v1.** `sponsorships`, `deal_applications`, and `deal_contracts` support disclosed paid posts and any future direct brand program; there is no in-app brand-deal marketplace. Creator money comes from qualified-view rewards and viewer gifts, paid through `payouts`.

### Trust & safety

| Entity | Fields | Notes |
| --- | --- | --- |
| `reports` | id, reporter_id, subject_type (video/comment/user/spot/product), subject_id, reason, detail, status, created_at, resolved_at | Anonymous to the reported party. |
| `moderation_actions` | id, report_id, subject_type, subject_id, action (none/label/limit/reach_reduce/remove/suspend), policy_code, reviewer_id, notes, created_at | Append-only audit trail. |
| `policy_flags` | subject_type, subject_id, flag (unsafe_food_handling/allergen_mislabel/undisclosed_ad/copyright), confidence, source (`model`/`human`), created_at | Model flags never auto-remove without human review for food content. |
| `appeals` | id, action_id, creator_id, body, status, decided_at | |

### Analytics & notifications

Visibility rule: personal analytics is readable only by the owner and only once `follower_count >= 100`. Monetization data additionally requires enrollment (1,000 followers + 18+). No endpoint exposes viewer identities, only aggregate counts and city-level distributions.

| Entity | Fields | Notes |
| --- | --- | --- |
| `analytics_daily` | subject_type, subject_id, date, views, unique_viewers, saves, shares, clicks, watch_time_ms, completion_rate | Nightly rollup; creator dashboard reads this. |
| `notification_events` | id, user_id, kind, actor_id, subject_id, payload jsonb, read_at, created_at | Outbox pattern → push worker. |
| `search_documents` | entity_type, entity_id, title, body, tags text[], cuisine, city, location_point, updated_at | v1 Postgres FTS + trigram; later a search engine. |

## 4. Key indexes & constraints

```sql
create unique index videos_creator_published_idx on videos (creator_id, published_at desc);
create index videos_feed_idx on videos (published_at desc) where status = 'ready' and visibility = 'public';
create index videos_kind_idx on videos (kind, published_at desc);
create index videos_cuisine_idx on videos (cuisine, published_at desc);
create index video_tags_lookup_idx on video_tags (tag, kind);
create index videos_location_idx on videos using gist (location_point);
create index likes_video_idx on likes (video_id);
create index comments_video_idx on comments (video_id, created_at desc) where status = 'visible';
create index spots_location_idx on spots using gist (point);
create index spots_open_idx on spots (city, price_level, cuisine);
create index challenge_entries_board_idx on challenge_entries (challenge_id, rank nulls last);
create unique index one_entry_per_week on challenge_entries (challenge_id, user_id, date_trunc('week', created_at));
create index analytics_daily_lookup_idx on analytics_daily (subject_type, subject_id, date desc);
```

Additional rules:

- `videos.is_sponsored = true` requires a linked `sponsor_brand_id` and a `video_products.disclosed = 'sponsored'` row — enforced by a trigger, not just the UI.
- `recipes.servings_base > 0`; ingredient `qty >= 0`; `rating between 1 and 5`.
- A display-name change within 7 days, or a username change within 30 days, is rejected by the API; `handle_changes` is the source of truth (not a client-side timer).
- Analytics reads require `follower_count >= 100`; monetization enrollment requires `follower_count >= 1000` and `age_verified_at is not null`. These checks are server-side, not UI-only.
- `likes_visibility` defaults to `private`; a public likes page is opt-in per user.
- Deleting a user anonymizes content rather than hard-deleting on first request: handle becomes `deleted_user_xxx`, media is removed after the 30-day grace period.
- All public API responses round coordinates to 3 decimals and omit `location_point` for users.

## 5. Feed ranking inputs (MVP, no ML)

Candidate set = following + nearby (≤ radius) + recent in preferred cuisines + trending by saves/hour.
Score:

```
score = 0.35 * predicted_save_rate
      + 0.20 * completion_rate
      + 0.15 * follow_affinity
      + 0.10 * cuisine_affinity
      + 0.10 * freshness
      + 0.05 * local_relevance
      + 0.05 * creator_diversity_penalty
```

Impression caps: max 2 videos per creator per session, max 40% from any single cuisine, underexposed creators get a small exploration boost. Every impression is logged with `source` so the ranking can be evaluated offline.

## 6. Media pipeline state

```
client upload ticket → direct upload to storage/Mux
  → asset.created webhook → status=processing
  → asset.ready webhook → poster + playback_id + duration → status=ready
  → moderation sample (frames + caption) → approved | limited | rejected
  → published_at set when approved (or immediately with a pending label for trusted creators)
```

`processing → failed` surfaces a retry in the creator's drafts; abandoned uploads produce no asset.

## 7. Search index fields

| Type | Searchable fields | Filters |
| --- | --- | --- |
| Video | caption, hashtags, cuisine, creator handle | cuisine, diet, allergen-free, price, distance, kind |
| Recipe | title, ingredient names, cuisine | time, difficulty, diet |
| Spot | name, cuisine, dishes, neighborhood, tags | open now (posted), price, distance, kind |
| Creator | name, handle, bio, cuisines | location, followers |
| Culture | name, country, region, dishes | country, region |

## 8. Privacy & retention

- **Device location:** used to compute a ranked candidate set; only a coarse city/neighborhood is persisted with the session unless the user saves a spot. No continuous background tracking.
- **Views:** raw events retained 30 days (90 for creators' own analytics), aggregates indefinitely.
- **Reports:** retained 2 years for trust & safety audit; reporter identity never revealed.
- **Payout identity:** KYC documents live with Stripe, not in our database; we store only the connected account id and status.
- **Deletion:** user-initiated delete → immediate de-listing, media purge at 30 days, analytics rows anonymized.
- **Allergen data:** creator-declared. The UI must state it cannot guarantee an allergen-free kitchen — this is a legal and safety requirement, not copy polish.

## 9. Prototype → production mapping

| Prototype (`src/types.ts` / `src/data.ts`) | Production table |
| --- | --- |
| `Creator` | `users` + `creator_profiles` |
| `Video` (+ `recipeId`, `spotId`, `productId`) | `videos` + `video_tags` + `video_products` |
| `Recipe` / `Ingredient` | `recipes` / `ingredients` |
| `Spot` | `spots` + `spot_hours` + `spot_dishes` |
| `Review` (rating on video) | `reviews` + video of kind `review` |
| `Tutorial` | `tutorials` + `tutorial_chapters` |
| `Challenge` + leaderboard | `challenges` + `challenge_entries` + `analytics_daily` |
| `Culture` | `cultures` + `culture_creators` + `culture_dishes` |
| `Product` | `products` + `affiliate_clicks` |
| `SponsorDeal` | `sponsorships` + `deal_applications` (data only; no marketplace UI) |
| `ProfileState` (name, handle, bio, pronouns, avatar, banner, links, cooldowns, likes privacy) | `users` + `creator_profiles` + `profile_links` + `handle_changes` |
| Personalization (`personalize.ts`) | Real-time affinity features computed from `likes`/`saves`/`follows`; nightly `analytics_daily` |
| Inbox gates | `creator_profiles.follower_count` + `creator_monetization` |
| Local store maps | Server-backed auth + Postgres; no local persistence of social graph |
