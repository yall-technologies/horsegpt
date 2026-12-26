-- Sharing a paper: who may be sent one, what happens when a paper goes in the trash, and what an undo takes back.
-- Replaces two functions (a paper in the trash is hidden from everyone but its owner; a barn's team sees papers set to "team",
-- which until now nobody did) and adds triggers and functions. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261226110200_horsegpt_papers_sharing.sql

create or replace function horsegpt.can_see_upload(p_upload uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.uploads u
    where u.id = p_upload and horsegpt.is_member() and (
      u.owner_id = (select auth.uid())
      or (u.status <> 'undone' and not horsegpt.blocked_either(u.owner_id) and (
        u.visibility = 'members'
        or (u.visibility = 'team' and u.barn_id is not null and horsegpt.records_team_can_see(u.barn_id))
        or exists (select 1 from horsegpt.upload_shares s
                   where s.upload_id = u.id and s.shared_with = (select auth.uid())
                     and s.revoked_at is null and s.expires_at > now())))));
$$;

-- The barn's team as the barn pages know it: its owner, and managers, staff and trainers who accepted.
create or replace function horsegpt.records_team_can_see(p_barn uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt._barn_access((select auth.uid()), p_barn, 'team');
$$;

-- "Team" needs a barn the owner of the file belongs to.
create function horsegpt.uploads_barn_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.barn_id is not null and not horsegpt._barn_access(new.owner_id, new.barn_id, 'any') then
    raise exception 'HG_NOT_FOUND: pick a barn you belong to' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function horsegpt.uploads_barn_guard() from public, anon, authenticated;
create trigger uploads_barn before insert or update of barn_id on horsegpt.uploads for each row execute function horsegpt.uploads_barn_guard();

-- A paper sent to one member follows the same rule as a private message, so an adult can't send a file to somebody else's child.
create function horsegpt.upload_shares_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.revoked_at is not null then return new; end if;
  if exists (select 1 from horsegpt.uploads u where u.id = new.upload_id and u.status = 'undone') then
    raise exception 'HG_IN_TRASH: take the file out of the trash first' using errcode = '22023';
  end if;
  if new.shared_with is not null and (horsegpt.youth_message_rule(new.owner_id, new.shared_with) <> 'ok'
     or exists (select 1 from horsegpt.blocks b where (b.blocker = new.owner_id and b.blocked = new.shared_with) or (b.blocker = new.shared_with and b.blocked = new.owner_id))) then
    raise exception 'HG_CANT_SHARE: this file can''t be sent to that member' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function horsegpt.upload_shares_guard() from public, anon, authenticated;
create trigger upload_shares_who before insert or update of shared_with, expires_at, revoked_at on horsegpt.upload_shares
  for each row when (new.revoked_at is null) execute function horsegpt.upload_shares_guard();

-- The person hears about it in the app.
create function horsegpt.upload_shares_tell()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.notify(new.shared_with, 'social', 'paper_shared', 'Someone shared a paper with you', null, '/uploads/file/' || new.upload_id, new.owner_id, 'upload', new.upload_id);
  return null;
end $$;
revoke all on function horsegpt.upload_shares_tell() from public, anon, authenticated;
create trigger upload_shares_told after insert on horsegpt.upload_shares
  for each row when (new.shared_with is not null) execute function horsegpt.upload_shares_tell();

-- Who has this paper, for its owner.
create function horsegpt.upload_shares_of(p_upload uuid)
returns table (id uuid, member_id uuid, member_name text, label text, is_link boolean, expires_at timestamptz, open_count integer, last_opened_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.shared_with, (select btrim(a.first_name || ' ' || a.last_name) from horsegpt.accounts a where a.user_id = s.shared_with),
         s.label, s.token_hash is not null, s.expires_at, s.open_count, s.last_opened_at, s.created_at
    from horsegpt.upload_shares s
   where s.upload_id = p_upload and s.owner_id = (select auth.uid()) and horsegpt.is_member() and s.revoked_at is null and s.expires_at > now()
   order by s.created_at desc limit 200
$$;
revoke all on function horsegpt.upload_shares_of(uuid) from public, anon;
grant execute on function horsegpt.upload_shares_of(uuid) to authenticated, service_role;

-- An undo also takes back the health records and the cost that paper made, unless somebody changed them since.
create function horsegpt.uploads_undo_made()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  update horsegpt.upload_shares s set revoked_at = now() where s.upload_id = new.id and s.revoked_at is null;
  for r in select l.id, l.target_id, l.created_at from horsegpt.upload_links l 
             where l.upload_id = new.id and l.target_kind = 'care_record' and l.action = 'created'
               and exists (select 1 from horsegpt.care_records c where c.id = l.target_id and c.updated_at <= l.created_at) loop
    delete from horsegpt.calendar_events e using horsegpt.care_records c
     where c.id = r.target_id and c.created_by = new.owner_id and e.id = c.calendar_event_id and e.created_by = new.owner_id and e.source_id = c.id;
    delete from horsegpt.expenses x using horsegpt.care_records c
     where c.id = r.target_id and x.care_record_id = c.id and x.created_by = new.owner_id and x.receipt_path = new.file_path;
    delete from horsegpt.care_records c where c.id = r.target_id and c.created_by = new.owner_id;
    delete from horsegpt.upload_links l where l.id = r.id;
  end loop;
  delete from horsegpt.expenses x where x.created_by = new.owner_id and x.receipt_path = new.file_path;
  return null;
end $$;
revoke all on function horsegpt.uploads_undo_made() from public, anon, authenticated;
create trigger uploads_undone after update of status on horsegpt.uploads
  for each row when (new.status = 'undone' and old.status <> 'undone') execute function horsegpt.uploads_undo_made();

-- Writes down which health record a checked paper made, so the undo knows.
create function horsegpt.upload_made_record(p_upload uuid, p_record uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u join horsegpt.care_records c on c.id = p_record
       where u.id = p_upload and u.owner_id = (select auth.uid()) and c.created_by = u.owner_id and c.animal_id = u.animal_id) then
    raise exception 'HG_NOT_OWNER: only the person who added the file can do that' using errcode = '42501';
  end if;
  insert into horsegpt.upload_links (upload_id, target_kind, target_id, action) values (p_upload, 'care_record', p_record, 'created')
  on conflict (upload_id, target_kind, target_id) do nothing;
end $$;
revoke all on function horsegpt.upload_made_record(uuid, uuid) from public, anon;
grant execute on function horsegpt.upload_made_record(uuid, uuid) to authenticated, service_role;
