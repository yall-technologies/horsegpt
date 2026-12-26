-- Undo of 20261226110200_horsegpt_papers_sharing.sql. Puts the two replaced functions back word for word.
drop trigger if exists uploads_undone on horsegpt.uploads;
drop trigger if exists uploads_barn on horsegpt.uploads;
drop trigger if exists upload_shares_told on horsegpt.upload_shares;
drop trigger if exists upload_shares_who on horsegpt.upload_shares;
drop function if exists horsegpt.upload_made_record(uuid, uuid);
drop function if exists horsegpt.uploads_undo_made();
drop function if exists horsegpt.upload_shares_of(uuid);
drop function if exists horsegpt.upload_shares_tell();
drop function if exists horsegpt.upload_shares_guard();
drop function if exists horsegpt.uploads_barn_guard();
create or replace function horsegpt.records_team_can_see(p_barn uuid)
returns boolean language sql stable security definer set search_path = '' as $function$
  select false;
$function$;
create or replace function horsegpt.can_see_upload(p_upload uuid)
returns boolean language sql stable security definer set search_path = '' as $function$
  select exists (
    select 1 from horsegpt.uploads u
    where u.id = p_upload and horsegpt.is_member() and (
      u.owner_id = (select auth.uid())
      or (u.visibility = 'members' and u.status <> 'undone' and not horsegpt.blocked_by_me(u.owner_id))
      or (u.visibility = 'team' and u.barn_id is not null and horsegpt.records_team_can_see(u.barn_id))
      or exists (select 1 from horsegpt.upload_shares s
                 where s.upload_id = u.id and s.shared_with = (select auth.uid())
                   and s.revoked_at is null and s.expires_at > now())));
$function$;
