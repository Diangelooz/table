-- Settings: reports, and account deletion from inside the app.
-- Run this in the Supabase SQL editor (or `supabase db push`).

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null,
  target_kind text not null check (target_kind in ('video', 'account', 'comment', 'other')),
  target_ref text,
  reason text not null,
  details text,
  created_at timestamptz not null default now()
);

alter table public.reports enable row level security;

drop policy if exists "reporters insert own" on public.reports;
create policy "reporters insert own"
  on public.reports for insert to authenticated
  with check (reporter_id = auth.uid());

drop policy if exists "reporters read own" on public.reports;
create policy "reporters read own"
  on public.reports for select to authenticated
  using (reporter_id = auth.uid());

-- Deleting the auth user cascades to profiles, posts, comments and follows
-- (all of those tables reference auth.users with on delete cascade).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
