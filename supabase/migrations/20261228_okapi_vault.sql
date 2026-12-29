-- Coffre documentaire Okapi (compte connecté).
-- Run in Supabase SQL Editor.

create table if not exists public.vault_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Document',
  kind text not null default 'autre',
  file_name text not null default 'document.txt',
  mime_type text not null default 'text/plain',
  body_text text not null default '',
  char_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vault_documents_user_created_idx
  on public.vault_documents (user_id, created_at desc);

alter table public.vault_documents enable row level security;

drop policy if exists "vault_documents_select_own" on public.vault_documents;
create policy "vault_documents_select_own"
  on public.vault_documents for select
  using (auth.uid() = user_id);

drop policy if exists "vault_documents_insert_own" on public.vault_documents;
create policy "vault_documents_insert_own"
  on public.vault_documents for insert
  with check (auth.uid() = user_id);

drop policy if exists "vault_documents_update_own" on public.vault_documents;
create policy "vault_documents_update_own"
  on public.vault_documents for update
  using (auth.uid() = user_id);

drop policy if exists "vault_documents_delete_own" on public.vault_documents;
create policy "vault_documents_delete_own"
  on public.vault_documents for delete
  using (auth.uid() = user_id);

grant select, insert, update, delete on table public.vault_documents to authenticated;
