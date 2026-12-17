-- 0007_collections.sql: named collections of posts, one per owner.
-- Run after 0002_posts.sql.
-- Safe to re-run: every object is created or replaced.

do $$
begin
  if to_regclass('public.posts') is null then
    raise exception using
      message = 'An earlier migration is missing. Run 0001_profiles.sql and 0002_posts.sql first, then run 0007_collections again.';
  end if;
end $$;

-- --------------------------------------------------------- collections
-- A collection is a private list of posts, like "Weeknight dinners".
-- Names are unique per owner, so a tap on Create cannot make a twin.

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);

create index if not exists collections_owner_idx
  on public.collections (owner_id, created_at desc);

alter table public.collections enable row level security;

drop policy if exists "own collections readable" on public.collections;
create policy "own collections readable"
  on public.collections for select to authenticated
  using (owner_id = auth.uid());

drop policy if exists "insert own collections" on public.collections;
create policy "insert own collections"
  on public.collections for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "delete own collections" on public.collections;
create policy "delete own collections"
  on public.collections for delete to authenticated
  using (owner_id = auth.uid());

-- ----------------------------------------------------- collection posts
-- One post sits in a collection once. The owner comes from the collection.

create table if not exists public.collection_posts (
  collection_id uuid not null references public.collections(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (collection_id, post_id)
);

create index if not exists collection_posts_post_idx
  on public.collection_posts (post_id);

alter table public.collection_posts enable row level security;

drop policy if exists "own collection posts readable" on public.collection_posts;
create policy "own collection posts readable"
  on public.collection_posts for select to authenticated
  using (exists (
    select 1 from public.collections c
    where c.id = collection_posts.collection_id and c.owner_id = auth.uid()
  ));

drop policy if exists "insert own collection posts" on public.collection_posts;
create policy "insert own collection posts"
  on public.collection_posts for insert to authenticated
  with check (
    exists (
      select 1 from public.collections c
      where c.id = collection_posts.collection_id and c.owner_id = auth.uid()
    )
    and exists (select 1 from public.posts p where p.id = collection_posts.post_id)
  );

drop policy if exists "delete own collection posts" on public.collection_posts;
create policy "delete own collection posts"
  on public.collection_posts for delete to authenticated
  using (exists (
    select 1 from public.collections c
    where c.id = collection_posts.collection_id and c.owner_id = auth.uid()
  ));

-- --------------------------------------------------------------- grants
-- Collections stay private: no anon access at all.

revoke insert, update, delete on public.collections from anon, authenticated;
grant select, delete on public.collections to authenticated;
grant insert (owner_id, name) on public.collections to authenticated;

revoke insert, update, delete on public.collection_posts from anon, authenticated;
grant select, delete on public.collection_posts to authenticated;
grant insert (collection_id, post_id) on public.collection_posts to authenticated;
