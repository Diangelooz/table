-- TABLE notifications and web push subscriptions.
-- Run after 0004_post_events.sql, in the Supabase SQL editor.
-- Then deploy supabase/functions/send-push and set its secrets.
-- Safe to re-run: every object is created or replaced.

-- -------------------------------------------------------- notifications

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('follow', 'comment', 'like', 'save')),
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx
  on public.notifications (user_id)
  where read_at is null;

alter table public.notifications enable row level security;

drop policy if exists "read own notifications" on public.notifications;
create policy "read own notifications"
  on public.notifications for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "mark own notifications read" on public.notifications;
create policy "mark own notifications read"
  on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "delete own notifications" on public.notifications;
create policy "delete own notifications"
  on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- Rows are written by the triggers below, never by the client.
revoke insert, update, delete on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- --------------------------------------------------------- trigger: follow

create or replace function public.notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.follower_id <> new.followee_id then
    insert into public.notifications (user_id, actor_id, kind)
    values (new.followee_id, new.follower_id, 'follow');
  end if;
  return new;
end;
$$;

drop trigger if exists notifications_on_follow on public.follows;
create trigger notifications_on_follow
  after insert on public.follows
  for each row execute function public.notify_on_follow();

-- -------------------------------------------------------- trigger: comment

create or replace function public.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  post_author uuid;
begin
  select author_id into post_author from public.posts where id = new.post_id;
  if post_author is not null and post_author <> new.author_id then
    insert into public.notifications (user_id, actor_id, kind, post_id, comment_id, body)
    values (post_author, new.author_id, 'comment', new.post_id, new.id, left(btrim(new.body), 140));
  end if;
  return new;
end;
$$;

drop trigger if exists notifications_on_comment on public.comments;
create trigger notifications_on_comment
  after insert on public.comments
  for each row execute function public.notify_on_comment();

-- ------------------------------------------------------- trigger: like
-- post_events is created by 0004_post_events.sql.

create or replace function public.notify_on_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  post_author uuid;
begin
  if new.kind <> 'like' or new.user_id is null then
    return new;
  end if;
  select author_id into post_author from public.posts where id = new.post_id;
  if post_author is not null and post_author <> new.user_id then
    insert into public.notifications (user_id, actor_id, kind, post_id)
    values (post_author, new.user_id, 'like', new.post_id);
  end if;
  return new;
end;
$$;

drop trigger if exists notifications_on_like on public.post_events;
create trigger notifications_on_like
  after insert on public.post_events
  for each row execute function public.notify_on_like();

-- ------------------------------------------------------------------ view

create or replace view public.notifications_feed
with (security_invoker = true) as
select
  n.id,
  n.kind,
  n.actor_id,
  n.post_id,
  n.comment_id,
  n.body,
  n.read_at,
  n.created_at,
  coalesce(pr.handle, 'cook') as actor_handle,
  coalesce(pr.display_name, 'Cook') as actor_name,
  coalesce(pr.banner_color, '#ff7a1a') as actor_color,
  pr.avatar_url as actor_avatar,
  pr.avatar_kind as actor_avatar_kind,
  p.poster_url as post_poster,
  p.caption as post_caption
from public.notifications n
left join public.profiles pr on pr.id = n.actor_id
left join public.posts p on p.id = n.post_id;

grant select on public.notifications_feed to authenticated;

-- Realtime drives the unread badge without a page reload.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- ------------------------------------------------------ push subscriptions

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "read own push subscriptions" on public.push_subscriptions;
create policy "read own push subscriptions"
  on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "insert own push subscriptions" on public.push_subscriptions;
create policy "insert own push subscriptions"
  on public.push_subscriptions for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "update own push subscriptions" on public.push_subscriptions;
create policy "update own push subscriptions"
  on public.push_subscriptions for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "delete own push subscriptions" on public.push_subscriptions;
create policy "delete own push subscriptions"
  on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
