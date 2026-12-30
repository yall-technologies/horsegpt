-- Deleting an account works whatever the member has done: nothing they are named on may stop it, and one stuck account no longer stops the nightly batch.
-- Money lines, signed papers, results sheets, staff logs and hidden posts stay; only the link to the account goes.
-- Nothing here deletes anybody: the nightly clean-up stays off (setting delete_closed_accounts).
-- Undo: web/supabase/undo/UNDO_20261226212900_horsegpt_account_can_go.sql

-- Records that outlive the account keep their typed names, amounts and dates.
alter table horsegpt.waiver_signatures alter column signer_user_id drop not null, alter column form_id drop not null, alter column profile_id drop not null;
alter table horsegpt.client_contracts alter column client_user_id drop not null;
alter table horsegpt.creator_earnings alter column creator_id drop not null;
alter table horsegpt.learn_affiliate_earnings alter column affiliate_id drop not null;
alter table horsegpt.learn_purchases alter column buyer_id drop not null, alter column creator_id drop not null;
alter table horsegpt.learn_memberships alter column member_id drop not null, alter column creator_id drop not null;
alter table horsegpt.sport_result_uploads alter column submitted_by drop not null;
alter table horsegpt.race_cards alter column created_by drop not null;

-- The logs nobody may change. One thing is let through: a link to an account that no longer exists goes empty, and nothing else on the row moves.
create or replace function horsegpt._only_link_emptied(p_old jsonb, p_new jsonb, p_col text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_old ->> p_col is not null and p_new ->> p_col is null and p_old - p_col = p_new - p_col
     and not exists (select 1 from auth.users u where u.id = (p_old ->> p_col)::uuid);
$$;
create or replace function horsegpt.forbid_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if horsegpt._only_link_emptied(to_jsonb(old), to_jsonb(new), case tg_table_name when 'audit_log' then 'actor' when 'sale_events' then 'account_id' end) then return new; end if;
  end if;
  raise exception 'HG_APPEND_ONLY: % rows cannot be changed or removed', tg_table_name using errcode = '42501';
end $$;
create or replace function horsegpt.research_refuse_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if tg_table_name = 'fact_change_log' and horsegpt._only_link_emptied(to_jsonb(old), to_jsonb(new), 'changed_by') then return new; end if;
  end if;
  raise exception 'HG_APPEND_ONLY: % rows cannot be changed or deleted', tg_table_name using errcode = '42501';
end $$;
create or replace function horsegpt.sport_result_log_no_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if horsegpt._only_link_emptied(to_jsonb(old), to_jsonb(new), 'actor') then return new; end if;
  end if;
  raise exception 'HG_APPEND_ONLY: the review log is never changed' using errcode = '42501';
end $$;

-- The guards on records people share, as they were, each letting the untying through and nothing else.
CREATE OR REPLACE FUNCTION horsegpt.keep_created_by()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('horsegpt.account_going', true), 'off') = 'on' then return new; end if;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.check_barn_horse()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('horsegpt.account_going', true), 'off') = 'on' then return new; end if;
  if new.client_user_id is not null and not horsegpt._barn_access(new.client_user_id, new.barn_id, 'any') then
    raise exception 'HG_NOT_ON_TEAM: invite the client to the barn first' using errcode = '22023';
  end if;
  if new.billpayer_user_id is not null and not horsegpt._barn_access(new.billpayer_user_id, new.barn_id, 'any') then
    raise exception 'HG_NOT_ON_TEAM: invite the bill payer to the barn first' using errcode = '22023';
  end if;
  return new;
end $function$;

create or replace function horsegpt.check_client_on_team()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_client uuid := (to_jsonb(new) ->> 'client_id')::uuid;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('horsegpt.account_going', true), 'off') = 'on' then return new; end if;
  if new.client_user_id is not null and not horsegpt._barn_access(new.client_user_id, new.barn_id, 'any') then
    raise exception 'HG_NOT_ON_TEAM: invite the client to the barn first' using errcode = '22023';
  end if;
  if v_client is not null and not exists (select 1 from horsegpt.money_clients c where c.id = v_client and c.barn_id = new.barn_id) then
    raise exception 'HG_NOT_YOUR_CLIENT: pick a client from this barn''s list' using errcode = '22023';
  end if;
  return new;
end $$;

CREATE OR REPLACE FUNCTION horsegpt.check_place_barn()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('horsegpt.account_going', true), 'off') = 'on' then return new; end if;
  if new.place_id is not null and not exists (
       select 1 from horsegpt.barn_places p where p.id = new.place_id and p.barn_id = new.barn_id) then
    raise exception 'HG_PLACE: that place is not at this barn' using errcode = '22023';
  end if;
  if tg_table_name = 'place_assignments' then
    if not horsegpt.animal_in_barn((to_jsonb(new) ->> 'animal_id')::uuid, new.barn_id) then
      raise exception 'HG_NOT_AT_BARN: add the horse to the barn first' using errcode = '22023';
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.check_assignees()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a uuid;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('horsegpt.account_going', true), 'off') = 'on' then return new; end if;
  foreach a in array coalesce(new.assignees, '{}') loop
    if not (a = new.created_by
            or horsegpt._event_can(a, new.created_by, new.barn_id, new.animal_id, new.area_code, '{}', new.visibility, false)
            or (new.barn_id is not null and new.visibility = 'shared' and horsegpt._barn_access(a, new.barn_id, 'any'))) then
      raise exception 'HG_BAD_ASSIGNEE: assign only people on this barn or horse' using errcode = '22023';
    end if;
  end loop;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.horse_milestone_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_most int; v_pins int;
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('horsegpt.account_going', true), 'off') = 'on' then return new; end if;
  if tg_op = 'UPDATE' then
    if current_setting('horsegpt.merging', true) is distinct from 'on' then new.animal_id := old.animal_id; end if;
    new.created_by := old.created_by; new.created_at := old.created_at; new.updated_at := now();
  else
    new.created_by := (select auth.uid());
  end if;
  perform pg_advisory_xact_lock(hashtextextended('horse_milestones:' || new.animal_id::text, 0));
  if tg_op = 'INSERT' then
    v_most := horsegpt.setting_int('horse_milestones_max', 300);
    if (select count(*) from horsegpt.horse_milestones m where m.animal_id = new.animal_id) >= v_most then
      raise exception 'HG_MILESTONES_FULL: % milestones a horse', v_most using errcode = '54000';
    end if;
  end if;
  if new.pinned and (tg_op = 'INSERT' or not old.pinned) then
    v_pins := horsegpt.setting_int('horse_milestones_pinned_max', 5);
    if (select count(*) from horsegpt.horse_milestones m where m.animal_id = new.animal_id and m.pinned) >= v_pins then
      raise exception 'HG_PINS_FULL: % pinned milestones a horse', v_pins using errcode = '54000';
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.horse_dna_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_most int := horsegpt.setting_int('horse_dna_max', 100);
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('horsegpt.account_going', true), 'off') = 'on' then return new; end if;
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    if current_setting('horsegpt.merging', true) is distinct from 'on' then new.animal_id := old.animal_id; end if;
    new.created_by := old.created_by; return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('horse_dna:' || new.animal_id::text, 0));
  if (select count(*) from horsegpt.horse_dna_tests d where d.animal_id = new.animal_id) >= v_most then raise exception 'HG_LIMIT: %', v_most using errcode = '54000'; end if;
  return new;
end $function$;

-- A planned cross with somebody else's horse keeps that horse's number or name when the horse goes; without either side it can't be saved.
create or replace function horsegpt._cross_keeps_horse()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_as text := left(coalesce(nullif(btrim(old.registry_ref), ''), old.name), 80);
begin
  update horsegpt.planned_crosses c set mare_registry_id = v_as where c.mare_animal_id = old.id and c.mare_registry_id is null and c.owner_id is distinct from old.owner_id;
  update horsegpt.planned_crosses c set stallion_registry_id = v_as where c.stallion_animal_id = old.id and c.stallion_registry_id is null and c.owner_id is distinct from old.owner_id;
  return old;
end $$;
create trigger animals_cross_keeps_horse before delete on horsegpt.animals for each row execute function horsegpt._cross_keeps_horse();

-- Runs once for an account, just before it goes, while everything it is tied to is still there.
create or replace function horsegpt._account_going()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_going text := coalesce(nullif(current_setting('horsegpt.account_going', true), ''), 'off'); v_hide text := coalesce(nullif(current_setting('horsegpt.allow_hide', true), ''), 'off'); v_page text := coalesce(nullif(current_setting('horsegpt.allow_page_admin', true), ''), 'off'); v_job text := coalesce(nullif(current_setting('horsegpt.job_internal', true), ''), 'off');
begin
  perform set_config('horsegpt.account_going', 'on', true);
  perform set_config('horsegpt.allow_hide', 'on', true);
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  perform set_config('horsegpt.job_internal', 'on', true);
  -- What a staff member hid stays hidden, and what they checked stays checked.
  update horsegpt.animals x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.barn_announcements x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.events x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.group_posts x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.groups x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.job_posts x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.meet_profiles x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.post_comments x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.posts x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.profiles x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt_lockbox.group_messages x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt_lockbox.dm_messages x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.learn_courses x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.learn_patterns x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.learn_videos x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.news_items x set hidden_by = null where x.hidden_by = old.id;
  update horsegpt.profiles x set verified_by = null where x.verified_by = old.id;
  update horsegpt.profiles x set made_from_upload_id = null where x.made_from_upload_id in (select u.id from horsegpt.uploads u where u.owner_id = old.id);
  -- What they wrote on somebody else's horse, or did at somebody else's barn.
  update horsegpt.horse_milestones x set created_by = null where x.created_by = old.id;
  update horsegpt.horse_dna_tests x set created_by = null where x.created_by = old.id;
  delete from horsegpt.horse_id_photos x using horsegpt.animal_photos p where p.id = x.photo_id and p.uploaded_by = old.id;  -- the photo goes with the account
  update horsegpt.horse_id_photos x set updated_by = null where x.updated_by = old.id;
  update horsegpt.barn_horses x set client_user_id = nullif(x.client_user_id, old.id), billpayer_user_id = nullif(x.billpayer_user_id, old.id) where old.id in (x.client_user_id, x.billpayer_user_id);
  update horsegpt.bookings x set host_user_id = null where x.host_user_id = old.id;
  -- A race stays or goes by its own rule when the account link is cut: race_cards_keep. Clearing the name here would skip that.
  -- A privacy request still says who asked.
  update horsegpt.data_requests x set user_id = null, requester_email = coalesce(x.requester_email, nullif(old.email, ''), 'no-email@account.invalid'),
         details = case when nullif(old.phone, '') is null then x.details else left(concat_ws(' ', x.details, 'Phone: ' || old.phone), 2000) end where x.user_id = old.id;
  -- Signed papers keep their words and the typed name, for the barn and for the person who signed.
  update horsegpt.waiver_signatures w set form_id = null, profile_id = null where w.profile_id in (select p.id from horsegpt.profiles p where p.owner_id = old.id)
      or w.form_id in (select f.id from horsegpt.waiver_forms f join horsegpt.profiles p on p.id = f.profile_id where p.owner_id = old.id);
  update horsegpt.waiver_signatures w set signer_user_id = null where w.signer_user_id = old.id;
  update horsegpt.client_contracts c set client_user_id = null where c.client_user_id = old.id and c.signed_at is not null;
  -- Money already made: the other side of the sale keeps its line.
  update horsegpt.learn_purchases b set buyer_id = nullif(b.buyer_id, old.id), creator_id = nullif(b.creator_id, old.id) where old.id in (b.buyer_id, b.creator_id);
  update horsegpt.learn_memberships b set member_id = nullif(b.member_id, old.id), creator_id = nullif(b.creator_id, old.id) where old.id in (b.member_id, b.creator_id);
  update horsegpt.creator_earnings e set creator_id = null where e.creator_id = old.id;
  update horsegpt.learn_affiliate_earnings e set affiliate_id = null where e.affiliate_id = old.id;
  update horsegpt.sport_result_uploads u set submitted_by = null where u.submitted_by = old.id;
  perform set_config('horsegpt.account_going', v_going, true);
  perform set_config('horsegpt.allow_hide', v_hide, true);
  perform set_config('horsegpt.allow_page_admin', v_page, true);
  perform set_config('horsegpt.job_internal', v_job, true);
  return old;
end $$;
create trigger horsegpt_account_going before delete on auth.users for each row execute function horsegpt._account_going();

-- The nightly job takes accounts one at a time, so one that can't go is left for the next night with a warning. An account still owed real money waits until it is paid.
create or replace function horsegpt.service_purge_closed_accounts(p_limit integer default 500)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n int := 0; r record;
begin
  if not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'delete_closed_accounts'), false) then
    return 0; -- switch off or missing: every closed account is kept
  end if;
  for r in select a.user_id from horsegpt.accounts a
            where a.status = 'closed' and a.reactivate_until <= now()
              and coalesce((select sum(e.cents) from horsegpt.cash_earnings(a.user_id) e where e.state <> 'paid'), 0) <= 0
            order by a.reactivate_until limit greatest(1, least(coalesce(p_limit, 500), 5000)) loop
    begin
      delete from auth.users u where u.id = r.user_id;
      v_n := v_n + 1;
    exception when others then
      raise warning 'closed account % was kept: %', r.user_id, sqlerrm;
    end;
  end loop;
  return v_n;
end $$;

revoke all on function horsegpt._only_link_emptied(jsonb, jsonb, text), horsegpt._cross_keeps_horse(), horsegpt._account_going() from public, anon, authenticated;
grant execute on function horsegpt._only_link_emptied(jsonb, jsonb, text) to service_role;  -- the log guards run as whoever writes
