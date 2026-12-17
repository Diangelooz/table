-- TABLE content slice: posts, comments, follows, feed views, and post media.
-- Run after 0001_profiles.sql, in the Supabase SQL editor.
-- Safe to re-run: every object is created or replaced.

-- ---------------------------------------------------------------- posts

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  caption text not null check (char_length(caption) between 1 and 400),
  cuisine text not null default '',
  diets text[] not null default '{}',
  kind text not null default 'reel'
    check (kind in ('reel', 'recipe', 'review', 'tutorial', 'hack', 'culture', 'shop', 'challenge')),
  poster_url text,
  media_url text,
  media_kind text not null default 'video'
    check (media_kind in ('video', 'image')),
  duration_seconds integer,
  location_label text not null default '',
  visibility text not null default 'public'
    check (visibility in ('public', 'followers', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_author_created_idx on public.posts (author_id, created_at desc);

alter table public.posts enable row level security;

drop policy if exists "posts readable" on public.posts;
create policy "posts readable"
  on public.posts for select
  using (visibility = 'public' or author_id = auth.uid());

drop policy if exists "insert own posts" on public.posts;
create policy "insert own posts"
  on public.posts for insert to authenticated
  with check (author_id = auth.uid());

drop policy if exists "update own posts" on public.posts;
create policy "update own posts"
  on public.posts for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

drop policy if exists "delete own posts" on public.posts;
create policy "delete own posts"
  on public.posts for delete to authenticated
  using (author_id = auth.uid());

-- Column-level privileges, same idea as profiles: the client may write content
-- and pointers, never the author, the ids, or the timestamps.
revoke insert, update on public.posts from anon, authenticated;
grant select on public.posts to anon, authenticated;
grant insert (
  author_id, caption, cuisine, diets, kind, poster_url, media_url,
  media_kind, duration_seconds, location_label, visibility
) on public.posts to authenticated;
grant update (
  caption, cuisine, diets, visibility, location_label,
  poster_url, media_url, media_kind, duration_seconds
) on public.posts to authenticated;
grant delete on public.posts to authenticated;

create or replace function public.posts_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  new.created_at := old.created_at;
  new.id := old.id;
  new.author_id := old.author_id;
  return new;
end;
$$;

drop trigger if exists posts_before_update on public.posts;
create trigger posts_before_update
  before update on public.posts
  for each row execute function public.posts_before_update();

-- ------------------------------------------------------------- comments

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists comments_post_created_idx on public.comments (post_id, created_at desc);

alter table public.comments enable row level security;

-- A comment is readable when its post is: the subquery runs under posts' RLS.
drop policy if exists "comments readable" on public.comments;
create policy "comments readable"
  on public.comments for select
  using (exists (
    select 1 from public.posts p where p.id = comments.post_id
  ));

drop policy if exists "insert own comments" on public.comments;
create policy "insert own comments"
  on public.comments for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (select 1 from public.posts p where p.id = comments.post_id)
  );

drop policy if exists "delete own comments" on public.comments;
create policy "delete own comments"
  on public.comments for delete to authenticated
  using (
    author_id = auth.uid()
    or exists (
      select 1 from public.posts p
      where p.id = comments.post_id and p.author_id = auth.uid()
    )
  );

-- Comments are immutable once posted: no update grant at all.
revoke insert, update on public.comments from anon, authenticated;
grant select on public.comments to anon, authenticated;
grant insert (post_id, author_id, body) on public.comments to authenticated;
grant delete on public.comments to authenticated;

-- -------------------------------------------------------------- follows

create table if not exists public.follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  followee_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

create index if not exists follows_followee_idx on public.follows (followee_id, created_at desc);

alter table public.follows enable row level security;

-- Public read: follower counts and "who follows whom" are part of the product.
drop policy if exists "follows readable" on public.follows;
create policy "follows readable"
  on public.follows for select
  using (true);

drop policy if exists "insert own follows" on public.follows;
create policy "insert own follows"
  on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and followee_id <> auth.uid());

drop policy if exists "delete own follows" on public.follows;
create policy "delete own follows"
  on public.follows for delete to authenticated
  using (follower_id = auth.uid());

revoke insert, update on public.follows from anon, authenticated;
grant select on public.follows to anon, authenticated;
grant insert (follower_id, followee_id) on public.follows to authenticated;
grant delete on public.follows to authenticated;

-- ---------------------------------------------------------------- views
-- Counters are derived here instead of stored, so no client can inflate them
-- and no trigger can drift. security_invoker keeps the base tables' RLS intact.

create or replace view public.profiles_public
with (security_invoker = true) as
select
  p.id,
  p.handle,
  p.display_name,
  p.bio,
  p.pronouns,
  p.links,
  p.avatar_url,
  p.avatar_kind,
  p.banner_color,
  p.banner_url,
  p.likes_public,
  p.display_name_updated_at,
  p.username_updated_at,
  p.created_at,
  (select count(*)::int from public.follows f where f.followee_id = p.id) as followers,
  (select count(*)::int from public.follows f where f.follower_id = p.id) as following_count
from public.profiles p;

-- posts_feed and comments_feed gain columns in 0006 and 0008. Create them
-- only when missing: CREATE OR REPLACE VIEW fails with "cannot drop columns
-- from view" if this file runs again after those newer views exist.
do $$
begin
  if to_regclass('public.posts_feed') is null then
    execute $view$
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
        (select count(*)::int from public.comments c where c.post_id = p.id) as comments_count,
        coalesce(pr.handle, 'cook') as author_handle,
        coalesce(pr.display_name, 'Cook') as author_name,
        pr.avatar_url as author_avatar,
        pr.avatar_kind as author_avatar_kind,
        coalesce(pr.banner_color, '#ff7a1a') as author_color
      from public.posts p
      left join public.profiles pr on pr.id = p.author_id;
    $view$;
  end if;
end $$;

do $$
begin
  if to_regclass('public.comments_feed') is null then
    execute $view$
      create view public.comments_feed
      with (security_invoker = true) as
      select
        c.id,
        c.post_id,
        c.author_id,
        c.body,
        c.created_at,
        coalesce(pr.handle, 'cook') as author_handle,
        coalesce(pr.display_name, 'Cook') as author_name,
        coalesce(pr.banner_color, '#ff7a1a') as author_color
      from public.comments c
      left join public.profiles pr on pr.id = c.author_id;
    $view$;
  end if;
end $$;

grant select on public.profiles_public to anon, authenticated;
grant select on public.posts_feed to anon, authenticated;
grant select on public.comments_feed to anon, authenticated;

-- ------------------------------------------------------ post media bucket
-- Public bucket for encoded videos and cover images; paths are `${user.id}/...`.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'posts',
  'posts',
  true,
  104857600,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "post media public read" on storage.objects;
create policy "post media public read"
  on storage.objects for select
  using (bucket_id = 'posts');

drop policy if exists "post media owner insert" on storage.objects;
create policy "post media owner insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'posts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "post media owner update" on storage.objects;
create policy "post media owner update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'posts'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'posts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "post media owner delete" on storage.objects;
create policy "post media owner delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'posts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
