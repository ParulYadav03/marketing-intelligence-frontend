-- Supabase schema for AI Marketing Intelligence Agent (demo, no auth)
-- Run this in Supabase SQL Editor.

create extension if not exists pgcrypto;

-- 1) Uploaded files (stores CSV content so refresh can restore the real file)
create table if not exists public.uploaded_files (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  file_name text not null,
  file_size integer,
  file_content text,
  file_type text,
  created_at timestamptz not null default now()
);

-- 2) Analyses (source of truth for results/recommendations after analyze)
create table if not exists public.analyses (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  file_name text,
  summary jsonb,
  insights jsonb,
  recommendations jsonb,
  raw_response jsonb,
  created_at timestamptz not null default now()
);

-- Safe migrations for existing tables (run even if table already existed)
alter table public.analyses add column if not exists user_id text;
alter table public.analyses add column if not exists file_name text;
alter table public.analyses add column if not exists summary jsonb;
alter table public.analyses add column if not exists insights jsonb;
alter table public.analyses add column if not exists recommendations jsonb;
alter table public.analyses add column if not exists raw_response jsonb;
alter table public.analyses add column if not exists created_at timestamptz default now();

-- 3) Recommendation apply/dismiss state
create table if not exists public.recommendations_state (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  recommendation_id text not null,
  status text not null check (status in ('applied', 'dismissed')),
  recommendation jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, recommendation_id)
);

create table if not exists public.recommendation_decisions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null default 'demo-user',
  analysis_id text not null,
  recommendation_id text not null,
  status text not null check (status in ('approved', 'rejected', 'later')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, analysis_id, recommendation_id)
);

-- Helpful indexes
create index if not exists idx_uploaded_files_user_created_at
  on public.uploaded_files (user_id, created_at desc);

create index if not exists idx_analyses_user_created_at
  on public.analyses (user_id, created_at desc);

create index if not exists idx_recommendations_state_user
  on public.recommendations_state (user_id, recommendation_id);
create index if not exists idx_recommendation_decisions_analysis
  on public.recommendation_decisions (user_id, analysis_id);

-- RLS (demo app: allow anon read/write). 
-- IMPORTANT: This is permissive for demo use only.
alter table public.uploaded_files enable row level security;
alter table public.analyses enable row level security;
alter table public.recommendations_state enable row level security;
alter table public.recommendation_decisions enable row level security;

-- Drop existing demo policies if re-running
drop policy if exists "anon_select_uploaded_files" on public.uploaded_files;
drop policy if exists "anon_insert_uploaded_files" on public.uploaded_files;
drop policy if exists "anon_update_uploaded_files" on public.uploaded_files;
drop policy if exists "anon_delete_uploaded_files" on public.uploaded_files;

drop policy if exists "anon_select_analyses" on public.analyses;
drop policy if exists "anon_insert_analyses" on public.analyses;
drop policy if exists "anon_update_analyses" on public.analyses;
drop policy if exists "anon_delete_analyses" on public.analyses;

drop policy if exists "anon_select_recommendations_state" on public.recommendations_state;
drop policy if exists "anon_insert_recommendations_state" on public.recommendations_state;
drop policy if exists "anon_update_recommendations_state" on public.recommendations_state;
drop policy if exists "anon_delete_recommendations_state" on public.recommendations_state;
drop policy if exists "anon_select_recommendation_decisions" on public.recommendation_decisions;
drop policy if exists "anon_insert_recommendation_decisions" on public.recommendation_decisions;
drop policy if exists "anon_update_recommendation_decisions" on public.recommendation_decisions;
drop policy if exists "anon_delete_recommendation_decisions" on public.recommendation_decisions;

-- Public (anon) policies for demo
create policy "anon_select_uploaded_files" on public.uploaded_files
  for select to anon using (true);
create policy "anon_insert_uploaded_files" on public.uploaded_files
  for insert to anon with check (true);
create policy "anon_update_uploaded_files" on public.uploaded_files
  for update to anon using (true) with check (true);
create policy "anon_delete_uploaded_files" on public.uploaded_files
  for delete to anon using (true);

create policy "anon_select_analyses" on public.analyses
  for select to anon using (true);
create policy "anon_insert_analyses" on public.analyses
  for insert to anon with check (true);
create policy "anon_update_analyses" on public.analyses
  for update to anon using (true) with check (true);
create policy "anon_delete_analyses" on public.analyses
  for delete to anon using (true);

create policy "anon_select_recommendations_state" on public.recommendations_state
  for select to anon using (true);
create policy "anon_insert_recommendations_state" on public.recommendations_state
  for insert to anon with check (true);
create policy "anon_update_recommendations_state" on public.recommendations_state
  for update to anon using (true) with check (true);
create policy "anon_delete_recommendations_state" on public.recommendations_state
  for delete to anon using (true);

create policy "anon_select_recommendation_decisions" on public.recommendation_decisions
  for select to anon using (true);
create policy "anon_insert_recommendation_decisions" on public.recommendation_decisions
  for insert to anon with check (true);
create policy "anon_update_recommendation_decisions" on public.recommendation_decisions
  for update to anon using (true) with check (true);
create policy "anon_delete_recommendation_decisions" on public.recommendation_decisions
  for delete to anon using (true);
