-- 0006_followups.sql: composer fields, safety, duets, watch time, push prefs.
-- Run after 0005_notifications.sql.
-- Safe to re-run: every object is created, altered or replaced.

-- Stop with a readable message when an earlier file was skipped. Without this
-- check the editor only says 'relation does not exist' and the fix is not clear.
do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.posts') is null
     or to_regclass('public.reports') is null
     or to_regclass('public.post_events') is null
     or to_regclass('public.notifications') is null then
    raise exception using
      message = 'An earlier migration is missing. Run these files in this order first: 0001_profiles, 0002_posts, 0003_settings, 0004_post_events, 0005_notifications. Then run 0006_followups again.';
  end if;
end $$;

-- ------------------------------------------------------- composer fields
-- Recipe, product, price, sponsored, comment and duet switches, and exact
-- coordinates, so a post keeps what the review screen showed.

alter table public.posts
  add column if not exists recipe_id text,
  add column if not exists product_id text,
  add column if not exists product_brand text,
  add column if not exists price_cents integer
    check (price_cents is null or price_cents >= 0),
  add column if not exists sponsored boolean not null default false,
  add column if not exists comments_off boolean not null default false,
  add column if not exists duets_off boolean not null default false,
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists parent_post_id uuid
    references public.posts(id) on delete set null,
  add column if not exists hidden boolean not null default false;

create index if not exists posts_parent_idx on public.posts (parent_post_id);
create index if not exists posts_lat_lng_idx on public.posts (lat, lng)
  where lat is not null and lng is not null;

-- The client may write the new content columns, never hidden or timestamps.
grant insert (
  recipe_id, product_id, product_brand, price_cents, sponsored,
  comments_off, duets_off, lat, lng, parent_post_id
) on public.posts to authenticated;
grant update (
  recipe_id, product_id, product_brand, price_cents, sponsored,
  comments_off, duets_off, lat, lng, parent_post_id
) on public.posts to authenticated;

-- Hidden posts drop out of the feed for everyone but their author.
drop view if exists public.posts_feed;
create view public.posts_feed
with (security_invoker = true) as
select
  p.id,
  p.author_id,
  p.caption,
  p.cuisine,
  p.diets,
  p.kind,
  p.poster_url,
  p.media_url,
  p.media_kind,
  p.duration_seconds,
  p.location_label,
  p.visibility,
  p.created_at,
  p.recipe_id,
  p.product_id,
  p.product_brand,
  p.price_cents,
  p.sponsored,
  p.comments_off,
  p.duets_off,
  p.lat,
  p.lng,
  p.parent_post_id,
  (select count(*)::int from public.comments c where c.post_id = p.id) as comments_count,
  coalesce(pr.handle, 'cook') as author_handle,
  coalesce(pr.display_name, 'Cook') as author_name,
  pr.avatar_url as author_avatar,
  pr.avatar_kind as author_avatar_kind,
  coalesce(pr.banner_color, '#ff7a1a') as author_color
from public.posts p
left join public.profiles pr on pr.id = p.author_id
where not p.hidden or p.author_id = auth.uid();

grant select on public.posts_feed to anon, authenticated;

-- A post with comments off does not take new comments. The author can turn
-- them back on later and the old comments stay.
drop policy if exists "insert own comments" on public.comments;
create policy "insert own comments"
  on public.comments for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.posts p
      where p.id = comments.post_id
        and not p.comments_off
        and not p.hidden
    )
  );

-- ------------------------------------------------------------- safety
-- Blocks, mutes and keyword mutes are private to the person who set them.

create table if not exists public.blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.blocks enable row level security;

drop policy if exists "read own blocks" on public.blocks;
create policy "read own blocks"
  on public.blocks for select to authenticated
  using (blocker_id = auth.uid());

drop policy if exists "insert own blocks" on public.blocks;
create policy "insert own blocks"
  on public.blocks for insert to authenticated
  with check (blocker_id = auth.uid());

drop policy if exists "delete own blocks" on public.blocks;
create policy "delete own blocks"
  on public.blocks for delete to authenticated
  using (blocker_id = auth.uid());

revoke all on public.blocks from anon, authenticated;
grant select, insert, delete on public.blocks to authenticated;

create table if not exists public.mutes (
  muter_id uuid not null references auth.users(id) on delete cascade,
  muted_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id),
  check (muter_id <> muted_id)
);

alter table public.mutes enable row level security;

drop policy if exists "read own mutes" on public.mutes;
create policy "read own mutes"
  on public.mutes for select to authenticated
  using (muter_id = auth.uid());

drop policy if exists "insert own mutes" on public.mutes;
create policy "insert own mutes"
  on public.mutes for insert to authenticated
  with check (muter_id = auth.uid());

drop policy if exists "delete own mutes" on public.mutes;
create policy "delete own mutes"
  on public.mutes for delete to authenticated
  using (muter_id = auth.uid());

revoke all on public.mutes from anon, authenticated;
grant select, insert, delete on public.mutes to authenticated;

create table if not exists public.keyword_mutes (
  user_id uuid not null references auth.users(id) on delete cascade,
  word text not null check (char_length(btrim(word)) between 1 and 60),
  created_at timestamptz not null default now(),
  primary key (user_id, word)
);

alter table public.keyword_mutes enable row level security;

drop policy if exists "read own keyword mutes" on public.keyword_mutes;
create policy "read own keyword mutes"
  on public.keyword_mutes for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "insert own keyword mutes" on public.keyword_mutes;
create policy "insert own keyword mutes"
  on public.keyword_mutes for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "delete own keyword mutes" on public.keyword_mutes;
create policy "delete own keyword mutes"
  on public.keyword_mutes for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.keyword_mutes from anon, authenticated;
grant select, insert, delete on public.keyword_mutes to authenticated;

-- A block also ends the follows in both directions.
create or replace function public.blocks_after_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and followee_id = new.blocked_id)
     or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return new;
end;
$$;

drop trigger if exists blocks_cleanup on public.blocks;
create trigger blocks_cleanup
  after insert on public.blocks
  for each row execute function public.blocks_after_insert();

-- -------------------------------------------------------- report review
-- Two things were missing: a status, and a way to read the queue.

alter table public.reports
  add column if not exists status text not null default 'open'
    check (status in ('open', 'hidden', 'kept')),
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists note text not null default '';

alter table public.profiles
  add column if not exists is_admin boolean not null default false;

drop policy if exists "admins read reports" on public.reports;
create policy "admins read reports"
  on public.reports for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin
    )
  );

drop policy if exists "admins update reports" on public.reports;
create policy "admins update reports"
  on public.reports for update to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin
    )
  );

revoke update on public.reports from anon, authenticated;
grant update (status, reviewed_at, reviewed_by, note) on public.reports to authenticated;
grant select on public.reports to authenticated;

-- Three different people reporting the same post hides it until review.
create or replace function public.maybe_hide_reported_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  reports_count int;
begin
  if new.target_kind <> 'video' or new.target_ref is null then
    return new;
  end if;

  select count(distinct r.reporter_id) into reports_count
  from public.reports r
  where r.target_kind = 'video'
    and r.target_ref = new.target_ref
    and r.status = 'open';

  if reports_count >= 3 then
    update public.posts
       set hidden = true
     where id::text = new.target_ref
       and not hidden;
  end if;

  return new;
end;
$$;

drop trigger if exists reports_maybe_hide on public.reports;
create trigger reports_maybe_hide
  after insert on public.reports
  for each row execute function public.maybe_hide_reported_post();

-- Admins hide or restore a post from the review queue. The flag itself stays
-- out of reach of the post author and of every other client.
create or replace function public.set_post_hidden(p_post_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_admin
  ) then
    raise exception 'not allowed';
  end if;

  update public.posts set hidden = p_hidden where id = p_post_id;
end;
$$;

revoke all on function public.set_post_hidden(uuid, boolean) from anon, authenticated;
grant execute on function public.set_post_hidden(uuid, boolean) to authenticated;

-- Delete this line, or add your own email, to get the review queue.
-- update public.profiles set is_admin = true
--  where id in (select id from auth.users where email = 'you@example.com');

-- ----------------------------------------------------------- watch time

alter table public.post_events
  add column if not exists watched_seconds integer
    check (watched_seconds is null or watched_seconds >= 0);

-- A client may correct its own view row once, to add the seconds watched.
drop policy if exists "add watch time to own view" on public.post_events;
create policy "add watch time to own view"
  on public.post_events for update to authenticated
  using (user_id = auth.uid() and kind = 'view')
  with check (user_id = auth.uid() and kind = 'view');

grant update (watched_seconds) on public.post_events to authenticated;

-- Average watch and completion per post. Completion means 90% or more.
create or replace view public.post_watch as
select
  p.id as post_id,
  p.author_id,
  count(e.id)::int as views,
  coalesce(sum(e.watched_seconds), 0)::int as watched_seconds,
  coalesce(round(avg(e.watched_seconds)), 0)::int as avg_watched_seconds,
  coalesce(
    round(100.0 * avg(
      case
        when coalesce(p.duration_seconds, 0) > 0
          and coalesce(e.watched_seconds, 0) >= p.duration_seconds * 0.9
        then 1 else 0
      end
    )),
    0
  )::int as completion_percent
from public.posts p
left join public.post_events e
  on e.post_id = p.id
 and e.kind = 'view'
 and e.user_id is not null
where p.visibility = 'public'
group by p.id, p.author_id, p.duration_seconds;

grant select on public.post_watch to authenticated;

-- --------------------------------------------------- push preferences
-- Stored with the profile so the sender can respect them without the app open.

alter table public.profiles
  add column if not exists notification_prefs jsonb not null default
    '{"follow": true, "comment": true, "like": true, "save": true, "push": true}'::jsonb,
  add column if not exists quiet_from integer,
  add column if not exists quiet_to integer,
  add column if not exists birth_year integer,
  add column if not exists age_checked_at timestamptz;

grant update (notification_prefs, quiet_from, quiet_to) on public.profiles
  to authenticated;

-- The sender groups likes into one row per post per 20 minutes.
alter table public.notifications
  add column if not exists actor_count integer not null default 1,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists notifications_bundle_idx
  on public.notifications (user_id, kind, post_id, read_at);

-- ------------------------------------------------------------ age gate
-- Stores the year only. Raises for anyone under 13, at the time of the check.

create or replace function public.record_age_check(p_year integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if p_year is null or p_year < 1900
     or p_year > extract(year from current_date)::int then
    raise exception 'invalid year';
  end if;
  if extract(year from current_date)::int - p_year < 13 then
    raise exception 'under 13';
  end if;

  update public.profiles
     set birth_year = p_year,
         age_checked_at = now()
   where id = auth.uid();
end;
$$;

revoke all on function public.record_age_check(integer) from anon, authenticated;
grant execute on function public.record_age_check(integer) to authenticated;

-- -------------------------------------------------------------- export
-- Everything the account holds, as one JSON document. Storage files are not
-- included, so tell the user to download their own videos too.

create or replace function public.export_my_data()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  result jsonb;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = uid),
    'posts', coalesce((
      select jsonb_agg(to_jsonb(p) order by p.created_at)
      from public.posts p where p.author_id = uid
    ), '[]'::jsonb),
    'comments', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.created_at)
      from public.comments c where c.author_id = uid
    ), '[]'::jsonb),
    'follows', coalesce((
      select jsonb_agg(to_jsonb(f) order by f.created_at)
      from public.follows f where f.follower_id = uid
    ), '[]'::jsonb),
    'likes', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.created_at)
      from public.post_events e where e.user_id = uid and e.kind = 'like'
    ), '[]'::jsonb),
    'saves', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.created_at)
      from public.post_events e where e.user_id = uid and e.kind = 'save'
    ), '[]'::jsonb),
    'reports', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at)
      from public.reports r where r.reporter_id = uid
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.export_my_data() from anon, authenticated;
grant execute on function public.export_my_data() to authenticated;
