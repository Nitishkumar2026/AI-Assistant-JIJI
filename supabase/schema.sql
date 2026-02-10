-- Learn with Jiji - Supabase schema, RLS, and seed data
-- Run in Supabase SQL editor.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'learner',
  created_at timestamptz not null default now()
);


create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', 'Jiji Learner'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  type text not null check (type in ('ppt', 'video')),
  tags text[] not null default '{}',
  storage_path text,
  public_url text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.queries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  query_text text not null,
  answer_text text not null,
  returned_resource_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.resources enable row level security;
alter table public.queries enable row level security;

-- PROFILES RLS
create policy "profiles_select_own"
on public.profiles
for select
using (auth.uid() = id);

create policy "profiles_update_own"
on public.profiles
for update
using (auth.uid() = id)
with check (auth.uid() = id);

create policy "profiles_insert_own"
on public.profiles
for insert
with check (auth.uid() = id);

-- RESOURCES RLS (authenticated users can read learning resources)
create policy "resources_select_authenticated"
on public.resources
for select
using (auth.role() = 'authenticated');

-- QUERIES RLS (users can only read/write their own query history)
create policy "queries_select_own"
on public.queries
for select
using (auth.uid() = profile_id);

create policy "queries_insert_own"
on public.queries
for insert
with check (auth.uid() = profile_id);

-- Optional: allow users to delete their own query history
create policy "queries_delete_own"
on public.queries
for delete
using (auth.uid() = profile_id);

-- Storage bucket for resource files
insert into storage.buckets (id, name, public)
values ('learning-resources', 'learning-resources', true)
on conflict (id) do nothing;

-- Storage policy: authenticated users can view files
create policy "storage_public_read_learning_resources"
on storage.objects
for select
using (bucket_id = 'learning-resources');

-- Seed resource rows
insert into public.resources (title, description, type, tags, storage_path, public_url)
values
  (
    'Presentation on RAG',
    'PowerPoint deck introducing Retrieval-Augmented Generation and enterprise use-cases.',
    'ppt',
    array['rag', 'retrieval', 'llm'],
    'rag/presentation-on-rag.pptx',
    'https://YOUR_PROJECT_ID.supabase.co/storage/v1/object/public/learning-resources/rag/presentation-on-rag.pptx'
  ),
  (
    'What is RAG? Retrieval-Augmented Generation',
    'Short explainer video for beginner AI learners.',
    'video',
    array['rag', 'video', 'llm'],
    'rag/what-is-rag.mp4',
    'https://YOUR_PROJECT_ID.supabase.co/storage/v1/object/public/learning-resources/rag/what-is-rag.mp4'
  )
on conflict do nothing;
