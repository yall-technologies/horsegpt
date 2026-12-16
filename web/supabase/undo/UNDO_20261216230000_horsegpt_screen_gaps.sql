-- Undo for 20261216230000_horsegpt_screen_gaps.sql. Run as the database owner, in one transaction.
-- Export first anything you want to keep: claims timeline (data_fix_events), votes, reputation, event claims,
-- ownership changes, leases, liens, disputes, people_history.
-- Rows that only the new rules allow are removed or changed so the old checks fit again (listed below).
begin;

-- 6 / 5 / 4: functions
drop function if exists horsegpt.invite_email_hint(text);
drop function if exists horsegpt.admin_find_members(text, text, int, int);
create or replace function horsegpt.admin_find_members(p_q text)
returns table (user_id uuid, member_no bigint, first_name text, last_name text, email text, status text,
               plan_slug text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(lower(btrim(coalesce(p_q, ''))), '');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can look up members' using errcode = '42501'; end if;
  return query
    select a.user_id, a.member_no, a.first_name, a.last_name, u.email::text, a.status,
           (select po.plan_slug from horsegpt.billing_plan_of(a.user_id) po), a.created_at
    from horsegpt.accounts a join auth.users u on u.id = a.user_id
    where v_q is null
       or (v_q ~ '^#?[0-9]{1,18}$' and a.member_no = ltrim(v_q, '#')::bigint)
       or position(v_q in lower(coalesce(u.email, ''))) > 0
       or position(v_q in lower(a.first_name || ' ' || a.last_name)) > 0
    order by a.created_at desc limit 50;
end $$;
revoke all on function horsegpt.admin_find_members(text) from public, anon;
grant execute on function horsegpt.admin_find_members(text) to authenticated;
drop function if exists horsegpt.admin_set_ticket_status(uuid, text, text), horsegpt.my_reports();
update horsegpt.support_tickets set topic = 'other' where topic = 'chat';
alter table horsegpt.support_tickets drop constraint if exists support_tickets_topic_check;
alter table horsegpt.support_tickets add constraint support_tickets_topic_check
  check (topic in ('plan', 'invite', 'horses', 'uploads', 'account', 'data', 'problem', 'safety', 'child_account', 'other'));

drop policy if exists post_tags_insert on horsegpt.post_tags;
delete from horsegpt.post_tags where tag_kind = 'event';
create policy post_tags_insert on horsegpt.post_tags for insert to authenticated
  with check (horsegpt.post_author(post_id) = (select auth.uid())
              and case tag_kind
                when 'member' then horsegpt.account_active(tag_id) and not horsegpt.blocked_either(tag_id)
                                   and (not horsegpt.is_minor_account(tag_id) or horsegpt.is_connected((select auth.uid()), tag_id))
                when 'profile' then exists (select 1 from horsegpt.profiles p where p.id = tag_id)
                else exists (select 1 from horsegpt.animals an where an.id = tag_id) end);
alter table horsegpt.post_tags drop constraint if exists post_tags_tag_kind_check;
alter table horsegpt.post_tags add constraint post_tags_tag_kind_check check (tag_kind in ('member', 'profile', 'animal'));
update horsegpt.post_reactions set kind = 'like' where kind in ('helpful', 'well_done');
alter table horsegpt.post_reactions drop constraint if exists post_reactions_kind_check;
alter table horsegpt.post_reactions add constraint post_reactions_kind_check check (kind in ('like', 'love', 'congrats'));
create or replace function horsegpt.post_visible(p_author uuid, p_audience text, p_team uuid, p_hidden timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_author = (select auth.uid())
      or (horsegpt.is_member() and (
            horsegpt.is_admin()
            or (p_hidden is null and horsegpt.account_active(p_author) and not horsegpt.blocked_either(p_author)
                and case p_audience
                      when 'everyone' then true
                      when 'followers' then horsegpt.follows_member((select auth.uid()), p_author)
                      else horsegpt.is_team_member(p_team) end)));
$$;
-- 'only me' posts become 'followers' (the closest old audience); change to taste before running.
update horsegpt.posts set audience = 'followers' where audience = 'only_me';
alter table horsegpt.posts drop constraint if exists posts_audience_check;
alter table horsegpt.posts add constraint posts_audience_check check (audience in ('everyone', 'followers', 'team'));

drop trigger if exists dm_members_request_state on horsegpt_lockbox.dm_members;
drop function if exists horsegpt.dm_member_request_state(), horsegpt.dm_inbox(text), horsegpt.dm_requests(),
  horsegpt.dm_answer_request(uuid, boolean), horsegpt.dm_thread_seen(uuid);
alter table horsegpt_lockbox.dm_members drop column if exists state, drop column if exists state_at;

-- 3: people
drop function if exists horsegpt.admin_dispute_settle(uuid, text), horsegpt.people_dispute_open(uuid, text),
  horsegpt.lease_end(uuid, date), horsegpt.lease_respond(uuid, boolean),
  horsegpt.lease_offer(uuid, uuid, text, text, date, date, text, text, text),
  horsegpt.ownership_change_answer(uuid, boolean), horsegpt.ownership_change_propose(uuid, jsonb, text, date, text),
  horsegpt.tie_set_can_add_records(uuid, boolean), horsegpt.people_make_primary(uuid), horsegpt.page_access_request(uuid, text, text),
  horsegpt.ties_claim_by_email(), horsegpt.tie_add_by_name(uuid, text, text, text, numeric, text);
drop trigger if exists animal_ties_freeze on horsegpt.animal_ties;
drop trigger if exists animal_ties_people_log on horsegpt.animal_ties;
drop table if exists horsegpt.people_history, horsegpt.animal_disputes, horsegpt.animal_liens, horsegpt.animal_leases,
  horsegpt.ownership_change_lines, horsegpt.ownership_changes, horsegpt_lockbox.tie_invites cascade;
drop function if exists horsegpt.ownership_change_visible(uuid), horsegpt.people_log(), horsegpt.guard_people_freeze(),
  horsegpt.animal_frozen(uuid);
create or replace function horsegpt.tie_add(
  p_animal uuid, p_role text, p_party_user uuid default null, p_party_profile uuid default null,
  p_permission text default 'view', p_start date default null, p_visibility text default 'members',
  p_source text default 'user', p_source_ref text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_mgr boolean; v_owner boolean; v_self boolean; v_perm text := coalesce(p_permission, 'view'); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_role is null or p_role = 'owner' or p_role not in ('co_owner', 'breeder', 'rider', 'trainer', 'lessee', 'lessor', 'nominator',
      'stallion_manager', 'standing_location', 'lives_at', 'media_manager', 'barn_manager', 'agent', 'other') then
    raise exception 'HG_BAD_ROLE: pick a role (owners change through a transfer)' using errcode = '22023';
  end if;
  if v_perm not in ('view', 'edit', 'manage') then raise exception 'HG_BAD_PERMISSION' using errcode = '22023'; end if;
  if num_nonnulls(p_party_user, p_party_profile) <> 1 then
    raise exception 'HG_BAD_PARTY: tie a member or a page (a name alone ties nothing)' using errcode = '22023';
  end if;
  if p_party_user is not null and not horsegpt.is_account(p_party_user) then
    raise exception 'HG_NOT_FOUND: member not found' using errcode = '22023';
  end if;
  if p_party_profile is not null and not horsegpt.can_view_profile(p_party_profile) then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  v_owner := exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me);
  v_mgr := horsegpt.can_manage_animal(p_animal);
  v_self := p_party_user = v_me or (p_party_profile is not null and horsegpt.owns_profile(p_party_profile));
  if not v_mgr and not (v_self and horsegpt.can_view_animal(p_animal)) then
    raise exception 'HG_NOT_ALLOWED: only the horse''s owner or managers can tie other people' using errcode = '42501';
  end if;
  if not v_mgr then v_perm := 'view'; end if; -- people asking to be tied get view; a manager can raise it later
  if v_perm = 'manage' and not v_owner then raise exception 'HG_OWNER_ONLY: only the owner can give manage rights' using errcode = '42501'; end if;
  insert into horsegpt.animal_ties (animal_id, party_user_id, party_profile_id, role, permission, status, start_date, source, source_ref,
                                    visibility, created_by, responded_at)
  values (p_animal, p_party_user, p_party_profile, p_role, v_perm,
          case when v_mgr and v_self then 'active' else 'pending' end,
          coalesce(p_start, current_date),
          case when p_source in ('user', 'registry', 'upload', 'admin') then p_source else 'user' end,
          left(p_source_ref, 200), case when p_visibility = 'private' then 'private' else 'members' end, v_me,
          case when v_mgr and v_self then now() end)
  returning id into v_id;
  return v_id;
end $$;
-- ties the old checks don't allow: name-only lines and the new roles are removed
delete from horsegpt.animal_ties where party_name is not null or role in ('vet', 'care', 'staff', 'client');
drop index if exists horsegpt.animal_ties_one_primary;
alter table horsegpt.animal_ties drop constraint if exists animal_ties_share_owners_only;
alter table horsegpt.animal_ties drop constraint if exists animal_ties_one_party;
alter table horsegpt.animal_ties add constraint animal_ties_one_party check (num_nonnulls(party_user_id, party_profile_id) = 1);
alter table horsegpt.animal_ties drop constraint if exists animal_ties_role_check;
alter table horsegpt.animal_ties add constraint animal_ties_role_check check (role in ('owner', 'co_owner', 'breeder', 'rider', 'trainer',
  'lessee', 'lessor', 'nominator', 'stallion_manager', 'standing_location', 'lives_at', 'media_manager', 'barn_manager', 'agent', 'other'));

-- 2: community
drop view if exists horsegpt.sire_stats_v, horsegpt.sire_offspring_results_v;
drop function if exists horsegpt.admin_decide_event_claim(uuid, boolean, text), horsegpt.event_claim_submit(uuid, text, text, text),
  horsegpt.my_record_trust(), horsegpt.records_claim_timeline(uuid), horsegpt.records_producer_respond(uuid, text, text),
  horsegpt.records_appeal_claim(uuid, text, text, uuid[]), horsegpt.records_withdraw_claim(uuid), horsegpt.records_audit_queue(int),
  horsegpt.record_vote(uuid, text, text);
drop trigger if exists data_fixes_track on horsegpt.data_fixes;
drop trigger if exists data_fixes_claim_guard on horsegpt.data_fixes;
drop function if exists horsegpt.data_fixes_track(), horsegpt.guard_data_fix_claim(), horsegpt._record_rights(uuid),
  horsegpt.data_fix_event(text, text), horsegpt.data_fix_animal(text, text);
drop table if exists horsegpt.event_claims, horsegpt.record_reputation, horsegpt.record_votes, horsegpt.data_fix_events,
  horsegpt.trust_levels cascade;
update horsegpt.data_fixes set status = 'rejected', review_note = coalesce(review_note, 'withdrawn') where status = 'withdrawn';
alter table horsegpt.data_fixes drop constraint if exists data_fixes_status_check;
alter table horsegpt.data_fixes add constraint data_fixes_status_check check (status in ('open', 'accepted', 'rejected', 'done'));
drop index if exists horsegpt.data_fixes_one_appeal;
drop index if exists horsegpt.data_fixes_producer_by_idx;
alter table horsegpt.data_fixes drop column if exists label, drop column if exists current_value, drop column if exists reason,
  drop column if exists link, drop column if exists evidence, drop column if exists trust_level, drop column if exists appeal_of,
  drop column if exists withdrawn_at, drop column if exists producer_answer, drop column if exists producer_note,
  drop column if exists producer_by, drop column if exists producer_at;

-- 1: uploads and records
drop function if exists horsegpt.animal_ancestor_set(uuid, text, text, text, uuid, text, text);
drop trigger if exists animal_parentage_trust on horsegpt.animal_parentage;
drop function if exists horsegpt.parentage_trust();
delete from horsegpt.animal_parentage where side not in ('sire', 'dam');
alter table horsegpt.animal_parentage drop column if exists trust_level;
alter table horsegpt.animal_parentage drop constraint if exists animal_parentage_side_check;
alter table horsegpt.animal_parentage add constraint animal_parentage_side_check check (side in ('sire', 'dam'));

drop function if exists horsegpt.care_note_add(text, text, uuid, uuid, date, text);
drop policy if exists care_records_select on horsegpt.care_records;
drop policy if exists care_records_insert on horsegpt.care_records;
drop policy if exists care_records_update on horsegpt.care_records;
drop policy if exists care_records_delete on horsegpt.care_records;
create policy care_records_select on horsegpt.care_records for select to authenticated using (horsegpt.can_see_horse(animal_id, area_code));
create policy care_records_insert on horsegpt.care_records for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.can_edit_horse(animal_id, area_code));
create policy care_records_update on horsegpt.care_records for update to authenticated
  using (horsegpt.can_edit_horse(animal_id, area_code)) with check (horsegpt.can_edit_horse(animal_id, area_code));
create policy care_records_delete on horsegpt.care_records for delete to authenticated using (horsegpt.can_edit_horse(animal_id, area_code));
drop function if exists horsegpt.can_add_animal_records(uuid, text);
-- barn-wide records and notes go (they have no horse); export them first if needed
delete from horsegpt.care_records where animal_id is null or kind like 'note\_%';
delete from horsegpt.care_record_kinds where kind like 'note\_%' and name = 'Note';
alter table horsegpt.care_records drop constraint if exists care_records_horse_or_barn;
alter table horsegpt.care_records alter column animal_id set not null;
drop index if exists horsegpt.care_records_barn_idx;
alter table horsegpt.care_records drop column if exists barn_id;

-- runs saved without a date block this step: give them a date (or delete them) first
alter table horsegpt.app_runs alter column run_on set not null;

create or replace function horsegpt.upload_link_record(p_upload uuid, p_target_kind text, p_target_id uuid,
  p_action text default 'created', p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload
       and u.owner_id = (select auth.uid()) and u.status in ('needs_review', 'saved')) then
    raise exception 'HG_NOT_OWNER: only the person who added the file can do that' using errcode = '42501';
  end if;
  if p_action not in ('created', 'linked', 'changed') or p_target_id is null then
    raise exception 'HG_BAD_ACTION: created, linked or changed' using errcode = '22023';
  end if;
  if p_target_kind = 'animal' and not exists (
      select 1 from horsegpt.animals a where a.id = p_target_id
        and (a.owner_id = (select auth.uid()) or (p_action = 'linked' and a.visibility = 'members'))) then
    raise exception 'HG_NOT_FOUND: that horse was not found' using errcode = '22023';
  end if;
  if p_target_kind = 'membership' and not exists (
      select 1 from horsegpt.memberships m where m.id = p_target_id and m.owner_id = (select auth.uid())) then
    raise exception 'HG_NOT_FOUND: that membership was not found' using errcode = '22023';
  end if;
  insert into horsegpt.upload_links (upload_id, target_kind, target_id, action, note)
  values (p_upload, p_target_kind, p_target_id, p_action, nullif(left(btrim(coalesce(p_note, '')), 300), ''))
  on conflict (upload_id, target_kind, target_id) do update set action = excluded.action, undone_at = null
  returning id into v_id;
  return v_id;
end $$;
drop function if exists horsegpt.upload_set_review(uuid, jsonb);
revoke update (note) on horsegpt.uploads from authenticated;
alter table horsegpt.uploads drop column if exists note, drop column if exists review, drop column if exists member_status,
  drop column if exists member_status_at;

commit;
