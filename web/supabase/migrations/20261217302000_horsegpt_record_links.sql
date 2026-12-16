-- One generic "link to" table so any record (an upload, an expense, a ride, a feed post, a video, a saved tool result)
-- can be tied to any number of horses, farms or barns, businesses and other animals. Owner-only.
-- Also record_files: extra photos, screenshots and PDFs attached to a record (money entries, rides).
-- UNDO: web/supabase/undo/UNDO_20261217302000_horsegpt_record_links.sql

create or replace function horsegpt.link_target_ok(p_kind text, p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'horse' then exists (select 1 from horsegpt.animals a where a.id = p_id
                              and (a.owner_id = (select auth.uid()) or horsegpt.has_animal_tie(a.id)))
    when 'farm' then exists (select 1 from horsegpt.profiles p where p.id = p_id and p.owner_id = (select auth.uid()))
    when 'business' then exists (select 1 from horsegpt.profiles p where p.id = p_id and p.owner_id = (select auth.uid()))
    when 'animal' then exists (select 1 from horsegpt.stock_animals s where s.id = p_id and s.owner_id = (select auth.uid()))
    else false end;
$$;
revoke all on function horsegpt.link_target_ok(text, uuid) from public, anon;
grant execute on function horsegpt.link_target_ok(text, uuid) to authenticated;

create table horsegpt.record_links (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_kind text not null check (source_kind in ('upload', 'expense', 'ride', 'feed_post', 'video', 'tool_result', 'other')),
  source_id uuid not null,
  target_kind text not null check (target_kind in ('horse', 'farm', 'business', 'animal')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  constraint record_links_once unique (owner_id, source_kind, source_id, target_kind, target_id)
);
create index record_links_source_idx on horsegpt.record_links (owner_id, source_kind, source_id);
create index record_links_target_idx on horsegpt.record_links (owner_id, target_kind, target_id);
alter table horsegpt.record_links enable row level security;
alter table horsegpt.record_links force row level security;
create policy record_links_select on horsegpt.record_links for select to authenticated using (owner_id = (select auth.uid()));
create policy record_links_insert on horsegpt.record_links for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.link_target_ok(target_kind, target_id));
create policy record_links_delete on horsegpt.record_links for delete to authenticated using (owner_id = (select auth.uid()));
revoke all on horsegpt.record_links from public, anon, authenticated;
grant select, insert, delete on horsegpt.record_links to authenticated;

create table horsegpt.record_files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_kind text not null check (source_kind in ('expense', 'ride', 'feed_post', 'other')),
  source_id uuid not null,
  file_path text not null check (char_length(file_path) <= 400 and file_path like owner_id::text || '/%'),
  file_name text check (file_name is null or char_length(file_name) <= 200),
  mime_type text check (mime_type is null or char_length(mime_type) <= 120),
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  created_at timestamptz not null default now()
);
create index record_files_source_idx on horsegpt.record_files (owner_id, source_kind, source_id);
alter table horsegpt.record_files enable row level security;
alter table horsegpt.record_files force row level security;
create policy record_files_select on horsegpt.record_files for select to authenticated using (owner_id = (select auth.uid()));
create policy record_files_insert on horsegpt.record_files for insert to authenticated with check (owner_id = (select auth.uid()));
create policy record_files_delete on horsegpt.record_files for delete to authenticated using (owner_id = (select auth.uid()));
revoke all on horsegpt.record_files from public, anon, authenticated;
grant select, insert, delete on horsegpt.record_files to authenticated;
