-- TABLE auth slice: profiles, RLS, signup trigger, and avatar storage policies.
-- Run this in the Supabase SQL editor (or with `supabase db push`).
-- Safe to re-run: every object is created or replaced.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text unique,
  display_name text not null default 'Cook',
  bio text not null default '',
  pronouns text not null default '',
  links jsonb not null default '[]'::jsonb,
  avatar_url text,
  avatar_kind text not null default 'image'
    check (avatar_kind in ('image', 'video', 'gif')),
  banner_color text not null default '#ff7a1a',
  banner_url text,
  likes_public boolean not null default false,
  followers integer not null default 0,
  display_name_updated_at timestamptz,
  username_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Anyone may read a profile; only the owner may write their own row.
drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public"
  on public.profiles for select
  using (true);

drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile"
  on public.profiles for insert to authenticated
  with check (id = auth.uid());

drop policy if exists "update own profile" on public.profiles;
create policy "update own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Column-level privileges: the app can only write the fields it actually edits.
-- followers, the rename timestamps, created_at and updated_at stay server-managed,
-- so a client cannot inflate its own follower count or backdate a handle change.
-- Revoke first: Supabase grants table-wide privileges on public tables by default.
revoke insert, update on public.profiles from anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert (
  id, handle, display_name, bio, pronouns, links,
  avatar_url, avatar_kind, banner_color, banner_url, likes_public
) on public.profiles to authenticated;
grant update (
  handle, display_name, bio, pronouns, links,
  avatar_url, avatar_kind, banner_color, banner_url, likes_public
) on public.profiles to authenticated;

-- Server-managed columns. security definer so the trigger can stamp columns the
-- caller has no privilege on.
create or replace function public.profiles_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  new.created_at := old.created_at;
  new.id := old.id;

  -- End users can never move their own follower count, even if a broader grant
  -- is added later. Server-side maintenance runs without a JWT (auth.uid() null).
  if auth.uid() is not null then
    new.followers := old.followers;
  end if;

  if new.display_name is distinct from old.display_name then
    new.display_name_updated_at := now();
  else
    new.display_name_updated_at := old.display_name_updated_at;
  end if;

  if new.handle is distinct from old.handle then
    new.username_updated_at := now();
  else
    new.username_updated_at := old.username_updated_at;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
drop trigger if exists profiles_before_update on public.profiles;
create trigger profiles_before_update
  before update on public.profiles
  for each row execute function public.profiles_before_update();

drop function if exists public.set_updated_at();

-- Every auth user gets a profile, whether they arrive by email or Google.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  display text;
  base text;
  candidate text;
  suffix int := 0;
begin
  display := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'cook'
  );

  -- Lowercase first so the negated class only ever sees [a-z0-9].
  base := trim(both '.' from regexp_replace(lower(display), '[^a-z0-9]+', '.', 'g'));
  if base = '' then
    base := 'cook';
  end if;
  if length(base) < 3 then
    base := base || 'cook';
  end if;

  candidate := left(base, 20);
  while exists (select 1 from public.profiles where handle = candidate) loop
    suffix := suffix + 1;
    candidate := left(base, 16) || suffix::text;
    if suffix > 50 then
      candidate := left(base, 8) || '.' || substr(replace(new.id::text, '-', ''), 1, 8);
      exit;
    end if;
  end loop;

  begin
    insert into public.profiles (id, handle, display_name)
    values (new.id, candidate, display)
    on conflict (id) do nothing;
  exception when unique_violation then
    -- A concurrent signup claimed the handle between the check and the insert.
    -- Fall back to a uuid suffix instead of failing the whole signup.
    insert into public.profiles (id, handle, display_name)
    values (
      new.id,
      left(base, 8) || '.' || substr(replace(new.id::text, '-', ''), 1, 8),
      display
    )
    on conflict (id) do nothing;
  end;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Public avatar bucket. Paths are `${user.id}/...`, and the policies enforce that.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  20971520,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatar public read" on storage.objects;
create policy "avatar public read"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "avatar owner insert" on storage.objects;
create policy "avatar owner insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatar owner update" on storage.objects;
create policy "avatar owner update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatar owner delete" on storage.objects;
create policy "avatar owner delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
