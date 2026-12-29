-- AgriSense AI PostgreSQL / Supabase Schema Migration
-- Includes strict Row Level Security (RLS), FK indexes, profile provisioning, and private leaf-images Storage bucket.

create extension if not exists "pgcrypto";

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 120),
  location_name text not null default '',
  latitude double precision not null default 17.9689 check (latitude between -90 and 90),
  longitude double precision not null default 79.5941 check (longitude between -180 and 180),
  default_unit text not null default 'acres' check (default_unit in ('acres', 'hectares')),
  preferred_language text not null default 'en' check (preferred_language in ('en', 'te', 'hi', 'ta', 'kn', 'mr')),
  primary_soil_type text not null default 'Loamy',
  farm_size double precision not null default 2 check (farm_size > 0),
  is_guest boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Farm Plots
create table if not exists public.farm_plots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plot_name text not null check (char_length(plot_name) between 1 and 100),
  area_value double precision not null check (area_value > 0),
  area_unit text not null default 'acres' check (area_unit in ('acres', 'hectares', 'sq_meters')),
  soil_type text not null,
  irrigation_type text not null,
  previous_crop text not null default '',
  created_at timestamptz not null default now()
);

-- 3. Advisories
create table if not exists public.advisories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plot_id uuid references public.farm_plots(id) on delete set null,
  crop_name text not null,
  growth_stage text not null,
  symptoms_text text not null,
  image_url text,
  severity_level text not null check (severity_level in ('Low', 'Moderate', 'High')),
  ai_response_json jsonb not null,
  weather_snapshot_json jsonb not null,
  input_meta_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 4. Advisory Follow-Up Messages
create table if not exists public.advisory_messages (
  id uuid primary key default gen_random_uuid(),
  advisory_id uuid not null references public.advisories(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

-- Indexes for query & FK performance
create index if not exists idx_farm_plots_user_id on public.farm_plots(user_id);
create index if not exists idx_advisories_user_created on public.advisories(user_id, created_at desc);
create index if not exists idx_advisories_plot_id on public.advisories(plot_id);
create index if not exists idx_advisories_severity on public.advisories(severity_level);
create index if not exists idx_advisory_messages_advisory_created on public.advisory_messages(advisory_id, created_at asc);

-- Enable Row Level Security on every exposed table
alter table public.profiles enable row level security;
alter table public.farm_plots enable row level security;
alter table public.advisories enable row level security;
alter table public.advisory_messages enable row level security;

-- Explicit schema & table grants for authenticated users (Data API access)
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.farm_plots to authenticated;
grant select, insert, update, delete on public.advisories to authenticated;
grant select, insert, update, delete on public.advisory_messages to authenticated;

-- RLS Policies: profiles
drop policy if exists "Users view own profile" on public.profiles;
drop policy if exists "Users insert own profile" on public.profiles;
drop policy if exists "Users update own profile" on public.profiles;

create policy "Users view own profile" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "Users insert own profile" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "Users update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- RLS Policies: farm_plots
drop policy if exists "Users manage own plots" on public.farm_plots;
drop policy if exists "Users view own plots" on public.farm_plots;
drop policy if exists "Users insert own plots" on public.farm_plots;
drop policy if exists "Users update own plots" on public.farm_plots;
drop policy if exists "Users delete own plots" on public.farm_plots;

create policy "Users view own plots" on public.farm_plots
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users insert own plots" on public.farm_plots
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update own plots" on public.farm_plots
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete own plots" on public.farm_plots
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- RLS Policies: advisories
drop policy if exists "Users manage own advisories" on public.advisories;
drop policy if exists "Users view own advisories" on public.advisories;
drop policy if exists "Users insert own advisories" on public.advisories;
drop policy if exists "Users update own advisories" on public.advisories;
drop policy if exists "Users delete own advisories" on public.advisories;

create policy "Users view own advisories" on public.advisories
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users insert own advisories" on public.advisories
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update own advisories" on public.advisories
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete own advisories" on public.advisories
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- RLS Policies: advisory_messages
drop policy if exists "Users manage messages for own advisories" on public.advisory_messages;
drop policy if exists "Users view messages for own advisories" on public.advisory_messages;
drop policy if exists "Users insert messages for own advisories" on public.advisory_messages;
drop policy if exists "Users delete messages for own advisories" on public.advisory_messages;

create policy "Users view messages for own advisories" on public.advisory_messages
  for select to authenticated
  using (
    exists (
      select 1 from public.advisories a
      where a.id = advisory_messages.advisory_id and a.user_id = (select auth.uid())
    )
  );

create policy "Users insert messages for own advisories" on public.advisory_messages
  for insert to authenticated
  with check (
    exists (
      select 1 from public.advisories a
      where a.id = advisory_messages.advisory_id and a.user_id = (select auth.uid())
    )
  );

create policy "Users delete messages for own advisories" on public.advisory_messages
  for delete to authenticated
  using (
    exists (
      select 1 from public.advisories a
      where a.id = advisory_messages.advisory_id and a.user_id = (select auth.uid())
    )
  );

-- Private Storage bucket for crop leaf images (5 MB limit, JPEG/PNG/WebP only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('leaf-images', 'leaf-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS policies (folder-scoped to auth.uid())
drop policy if exists "Users read own leaf images" on storage.objects;
drop policy if exists "Users upload own leaf images" on storage.objects;
drop policy if exists "Users update own leaf images" on storage.objects;
drop policy if exists "Users delete own leaf images" on storage.objects;

create policy "Users read own leaf images" on storage.objects
  for select to authenticated
  using (bucket_id = 'leaf-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users upload own leaf images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'leaf-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users update own leaf images" on storage.objects
  for update to authenticated
  using (bucket_id = 'leaf-images' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'leaf-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users delete own leaf images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'leaf-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
