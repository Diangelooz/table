-- TABLE analytics slice: post events and the counters built from them.
-- Run this in the Supabase SQL editor.
-- 0005_notifications.sql reads post_events, so run this file first.
-- Safe to re-run: every object is created or replaced.

-- --------------------------------------------------------------- events
-- One row per view, like, save or share. Counters are counted from this
-- table, so no client can write a total and no stored number can drift.

create table if not exists public.post_events (
  id bigint generated always as identity primary key,
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('view', 'like', 'save', 'share')),
  event_day date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists post_events_post_idx on public.post_events (post_id, kind);
create index if not exists post_events_user_idx on public.post_events (user_id, kind);
create index if not exists post_events_day_idx on public.post_events (event_day desc);

-- One view per viewer per post per day.
create unique index if not exists post_events_one_view_idx
  on public.post_events (post_id, user_id, kind, event_day)
  where kind = 'view' and user_id is not null;

-- Like, save and share happen once per viewer per post.
create unique index if not exists post_events_one_action_idx
  on public.post_events (post_id, user_id, kind)
  where kind in ('like', 'save', 'share') and user_id is not null;

alter table public.post_events enable row level security;

drop policy if exists "insert own events" on public.post_events;
create policy "insert own events"
  on public.post_events for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.posts p where p.id = post_events.post_id)
  );

-- A viewer can take back a like or a save. Views stay.
drop policy if exists "delete own like or save" on public.post_events;
create policy "delete own like or save"
  on public.post_events for delete to authenticated
  using (user_id = auth.uid() and kind in ('like', 'save'));

revoke all on public.post_events from anon, authenticated;
grant insert (post_id, kind) on public.post_events to authenticated;
grant delete on public.post_events to authenticated;

-- ---------------------------------------------------------------- totals
-- Owner-rights views: they read the base tables directly, expose counts
-- only, and never reveal who liked what. Likes stay private.

create or replace view public.post_stats as
select
  p.id as post_id,
  p.author_id,
  (select count(*)::int from public.post_events e
    where e.post_id = p.id and e.kind = 'view') as views,
  (select count(*)::int from public.post_events e
    where e.post_id = p.id and e.kind = 'like') as likes,
  (select count(*)::int from public.post_events e
    where e.post_id = p.id and e.kind = 'save') as saves,
  (select count(*)::int from public.post_events e
    where e.post_id = p.id and e.kind = 'share') as shares,
  (select count(*)::int from public.comments c
    where c.post_id = p.id) as comments
from public.posts p
where p.visibility = 'public';

-- Daily rollup per post. Comments join here as a kind, so a date range
-- shows a consistent picture for every number.
create or replace view public.post_events_daily as
with events as (
  select
    e.post_id,
    p.author_id,
    e.kind,
    e.event_day,
    count(*)::int as total
  from public.post_events e
  join public.posts p on p.id = e.post_id
  where p.visibility = 'public'
  group by e.post_id, p.author_id, e.kind, e.event_day
),
comments as (
  select
    c.post_id,
    p.author_id,
    'comment'::text as kind,
    c.created_at::date as event_day,
    count(*)::int as total
  from public.comments c
  join public.posts p on p.id = c.post_id
  where p.visibility = 'public'
  group by c.post_id, p.author_id, c.created_at::date
)
select * from events
union all
select * from comments;

grant select on public.post_stats to anon, authenticated;
grant select on public.post_events_daily to anon, authenticated;
