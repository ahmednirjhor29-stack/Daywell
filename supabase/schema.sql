create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 32),
  created_at timestamptz not null default now()
);

create table if not exists public.day_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_date date not null,
  gratitude text not null default '',
  feeling text not null default '',
  intentions text not null default '',
  mood text check (mood is null or mood in ('radiant', 'good', 'okay', 'low', 'heavy')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, entry_date)
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_date date not null,
  kind text not null check (kind in ('achievement', 'memory', 'sad')),
  title text not null check (char_length(title) <= 100),
  body text not null check (char_length(body) <= 5000),
  created_at timestamptz not null default now()
);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_date date not null,
  story_id uuid references public.stories(id) on delete cascade,
  object_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  category text not null check (category in ('reflection', 'story')),
  created_at timestamptz not null default now()
);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('idea', 'change', 'note')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  accent_color text not null default '#78aee8',
  updated_at timestamptz not null default now(),
  check (accent_color in ('#78aee8', '#a895e5', '#7fae98', '#e89c7f', '#dc8ea9'))
);

create index if not exists day_entries_feed_idx on public.day_entries (entry_date desc);
create index if not exists stories_feed_idx on public.stories (entry_date desc);

create or replace function public.handle_new_daywell_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 32), ''), 'Daywell member')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_daywell_user_created on auth.users;
create trigger on_daywell_user_created
  after insert on auth.users
  for each row execute function public.handle_new_daywell_user();

insert into public.profiles (id, display_name)
select
  id,
  coalesce(nullif(left(trim(raw_user_meta_data ->> 'display_name'), 32), ''), 'Daywell member')
from auth.users
on conflict (id) do nothing;

alter table public.profiles enable row level security;
alter table public.day_entries enable row level security;
alter table public.stories enable row level security;
alter table public.media_assets enable row level security;
alter table public.feedback enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "Members can read display names" on public.profiles;
create policy "Members can read display names" on public.profiles
  for select to authenticated using (true);

drop policy if exists "Users update their own display name" on public.profiles;
create policy "Users update their own display name" on public.profiles
  for update to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "Members can read daily entries" on public.day_entries;
create policy "Members can read daily entries" on public.day_entries
  for select to authenticated using (true);

drop policy if exists "Members can read stories" on public.stories;
create policy "Members can read stories" on public.stories
  for select to authenticated using (true);

drop policy if exists "Members can read media records" on public.media_assets;
create policy "Members can read media records" on public.media_assets
  for select to authenticated using (true);

drop policy if exists "Users manage their own day entries" on public.day_entries;
create policy "Users manage their own day entries" on public.day_entries
  for all using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own stories" on public.stories;
create policy "Users manage their own stories" on public.stories
  for all using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own media records" on public.media_assets;
create policy "Users manage their own media records" on public.media_assets
  for all using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (story_id is null or exists (
      select 1 from public.stories
      where stories.id = media_assets.story_id
        and stories.user_id = (select auth.uid())
    ))
  );

drop policy if exists "Users manage their own feedback" on public.feedback;
create policy "Users manage their own feedback" on public.feedback
  for all using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own settings" on public.user_settings;
create policy "Users manage their own settings" on public.user_settings
  for all using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'journal-media',
  'journal-media',
  false,
  26214400,
  array['image/*', 'audio/*', 'video/*']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read their own journal files" on storage.objects;
create policy "Users read their own journal files" on storage.objects
  for select using (
    bucket_id = 'journal-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Members can read journal files" on storage.objects;
create policy "Members can read journal files" on storage.objects
  for select to authenticated using (bucket_id = 'journal-media');

drop policy if exists "Users upload their own journal files" on storage.objects;
create policy "Users upload their own journal files" on storage.objects
  for insert with check (
    bucket_id = 'journal-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users update their own journal files" on storage.objects;
create policy "Users update their own journal files" on storage.objects
  for update using (
    bucket_id = 'journal-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'journal-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users delete their own journal files" on storage.objects;
create policy "Users delete their own journal files" on storage.objects
  for delete using (
    bucket_id = 'journal-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
