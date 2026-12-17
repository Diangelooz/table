# SETUP

Supabase steps for accounts, notifications, push and analytics.
Do them in this order.

Replace `<project-ref>` with your Supabase project ref.

## 1. SQL files

Open the Supabase SQL editor. Paste and run each file, in this order:

1. `0001_profiles.sql`
2. `0002_posts.sql`
3. `0003_settings.sql`
4. `0004_post_events.sql`
5. `0005_notifications.sql`
6. `0006_followups.sql`
7. `0007_collections.sql`
8. `0008_comment_social.sql`

Run `0004` before `0005`. The like trigger reads `post_events`.
Run `0006` before `0007` and `0008`. It adds the composer fields, blocks,
mutes, duets, watch time and the export function.
`0007` adds saved collections. `0008` adds comment replies and comment likes.
If a file shows an error, stop. Fix it before you run the next one.
`ERROR: cannot drop columns from view` means an old copy of `0002_posts.sql`
ran after `0006` or `0008`. Copy `0002` again and run the files in order.
`0006` checks for the earlier tables. If one is missing, it stops and tells
you which file to run. That error is not a bug in `0006`.

## 1b. Make yourself an admin

The report queue is admin only. Run this once, with your email:

```sql
update public.profiles set is_admin = true
 where id in (select id from auth.users where email = 'you@example.com');
```

Reports appear in Settings. Three reports on one post hide it before you look.

## 2. Push

Do these seven steps in order. Push does nothing until all of them are done.
The app shows "Push is not on yet" until step 5 is done and the site is built
again.

1. Make the key pair on your computer:

   ```
   npx web-push generate-vapid-keys
   ```

   Keep both keys. Never commit them.

2. Open Edge Functions, then Secrets. Add four secrets. These are the names:

   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT` (a mailto address, for example `mailto:you@example.com`)
   - `PUSH_WEBHOOK_SECRET` (a long random string)

3. Deploy the function from the project folder:

   ```
   npx supabase functions deploy send-push
   ```

4. Open the `send-push` function, go to Settings, and turn off Verify JWT.
   The function checks its own secret.

5. Put the public key in the site env, in `.env.local`:

   ```
   VITE_VAPID_PUBLIC_KEY=<your public key>
   ```

   The public key is safe in the browser. Never put the private key there.
   Build the site again after you change it.

6. Add the webhook. In the dashboard open Integrations, then Webhooks, then
   New webhook. It is under Integrations, not Database.

   - Table: `public.notifications`
   - Event: `INSERT`
   - Method: `POST`
   - URL: `https://<project-ref>.supabase.co/functions/v1/send-push`
   - Header: `Content-Type: application/json`
   - Header: `Authorization: Bearer <PUSH_WEBHOOK_SECRET>`

7. Test it. See step 3 below.

The function reads the notification settings from the profile, so a kind can be
turned off, push can be turned off, and quiet hours silence it. Likes on one
post within 20 minutes arrive as one push. Redeploy `send-push` after a code
change, or the old copy keeps running.

## 3. Test

1. Open the app in two accounts. Use a normal window and a private window.
2. On the account that should get the push, open Settings, Notifications,
   and tap Allow.
3. From the other account, follow, comment or like.
4. The push arrives. Inbox shows the new activity and a badge.
5. Open one of your own posts and stay 2 seconds. Then open Inbox, Creator
   tools, Analytics. The view is counted. Watch the whole clip, then reload:
   average watch and finish percent appear.
6. Tap Share on a post and copy the link. Open it in a new tab. It lands on
   that post. With the optional function, the link also shows a card.
7. Open a post from another cook, tap Share, then Not interested. It leaves
   the feed.
8. Settings, Blocked and muted: block an account and check its posts are gone
   from the feed, comments and search.
9. Settings, Download my data. A JSON file arrives.

Push needs HTTPS. On iPhone it only works after the site is on the Home Screen.

If it fails:

- `Unauthorized` in the function log: the header secret does not match.
- `VAPID keys are not set`: a secret is missing.
- No push at all: check that the webhook exists, that it is an INSERT on
  `public.notifications`, and that Verify JWT is off on the function.
- No push on iPhone: add the site to the Home Screen first.
- No numbers in Analytics: run `0004_post_events.sql`.

## 4. Optional: link previews

Deploy `post-meta` the same way as `send-push`, turn off Verify JWT, and set
`VITE_POST_META_BASE=https://<project-ref>.supabase.co/functions/v1/post-meta`.
Also set `VITE_SHARE_BASE` to the public app URL. Without these, a share link
still opens the app on the post, but it has no preview card.
