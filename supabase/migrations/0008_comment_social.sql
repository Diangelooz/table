-- 0008_comment_social.sql: replies and comment likes.
-- Run after 0006_followups.sql.
-- Safe to re-run: every object is created, altered or replaced.

-- Stop with a readable message when an earlier file was skipped.
do $$
begin
  if to_regclass('public.comments') is null
     or to_regclass('public.blocks') is null then
    raise exception using
      message = 'An earlier migration is missing. Run 0001_profiles through 0006_followups in order first, then run 0008_comment_social again.';
  end if;
end $$;

-- --------------------------------------------------------------- replies
-- One level only: a reply points at a top comment, never at another reply.

alter table public.comments
  add column if not exists parent_id uuid
    references public.comments (id) on delete cascade;

create index if not exists comments_parent_idx
  on public.comments (parent_id, created_at);

create or replace function public.comments_check_parent()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  parent_parent uuid;
  parent_post uuid;
begin
  if new.parent_id is null then
    return new;
  end if;

  select c.parent_id, c.post_id
    into parent_parent, parent_post
    from public.comments c
   where c.id = new.parent_id;

  if parent_post is null then
    raise exception using message = 'That comment was removed.';
  end if;

  if parent_parent is not null then
    raise exception using message = 'Reply to the first comment only.';
  end if;

  if parent_post <> new.post_id then
    raise exception using message = 'A reply must be on the same post.';
  end if;

  return new;
end $$;

drop trigger if exists comments_check_parent on public.comments;
create trigger comments_check_parent
  before insert on public.comments
  for each row execute function public.comments_check_parent();

-- The client may write parent_id. The rest of the column grants stay as they
-- were in 0002: comments are still immutable once posted.
grant insert (post_id, author_id, body, parent_id) on public.comments to authenticated;

-- ---------------------------------------------------------- comment likes

create table if not exists public.comment_likes (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index if not exists comment_likes_comment_idx
  on public.comment_likes (comment_id);

alter table public.comment_likes enable row level security;

drop policy if exists "comment likes readable" on public.comment_likes;
create policy "comment likes readable"
  on public.comment_likes for select
  using (exists (
    select 1 from public.comments c where c.id = comment_likes.comment_id
  ));

drop policy if exists "insert own comment likes" on public.comment_likes;
create policy "insert own comment likes"
  on public.comment_likes for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.comments c where c.id = comment_likes.comment_id)
  );

drop policy if exists "delete own comment likes" on public.comment_likes;
create policy "delete own comment likes"
  on public.comment_likes for delete to authenticated
  using (user_id = auth.uid());

revoke insert, update on public.comment_likes from anon, authenticated;
grant select on public.comment_likes to anon, authenticated;
grant insert (comment_id, user_id) on public.comment_likes to authenticated;
grant delete on public.comment_likes to authenticated;

-- ---------------------------------------------------------- comments view
-- Same columns as before, plus the reply target and the like numbers.

drop view if exists public.comments_feed;
create view public.comments_feed
with (security_invoker = true) as
select
  c.id,
  c.post_id,
  c.author_id,
  c.body,
  c.created_at,
  c.parent_id,
  coalesce(pr.handle, 'cook') as author_handle,
  coalesce(pr.display_name, 'Cook') as author_name,
  coalesce(pr.banner_color, '#ff7a1a') as author_color,
  (select count(*)::int from public.comment_likes l where l.comment_id = c.id) as likes_count,
  exists (
    select 1 from public.comment_likes l
    where l.comment_id = c.id and l.user_id = auth.uid()
  ) as liked_by_me
from public.comments c
left join public.profiles pr on pr.id = c.author_id;

grant select on public.comments_feed to anon, authenticated;
