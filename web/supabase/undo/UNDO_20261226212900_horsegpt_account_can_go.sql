-- Undo: accounts tied to other people's records can't be deleted again, and the nightly job works in one batch. A column goes back to required unless a link in it was already emptied; that one stays optional.
drop trigger if exists horsegpt_account_going on auth.users;
drop function if exists horsegpt._account_going();
drop trigger if exists animals_cross_keeps_horse on horsegpt.animals;
drop function if exists horsegpt._cross_keeps_horse();
CREATE OR REPLACE FUNCTION horsegpt.keep_created_by()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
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
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    if current_setting('horsegpt.merging', true) is distinct from 'on' then new.animal_id := old.animal_id; end if;
    new.created_by := old.created_by; return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('horse_dna:' || new.animal_id::text, 0));
  if (select count(*) from horsegpt.horse_dna_tests d where d.animal_id = new.animal_id) >= v_most then raise exception 'HG_LIMIT: %', v_most using errcode = '54000'; end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.forbid_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  raise exception 'HG_APPEND_ONLY: % rows cannot be changed or removed', tg_table_name using errcode = '42501';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.research_refuse_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  raise exception 'HG_APPEND_ONLY: % rows cannot be changed or deleted', tg_table_name using errcode = '42501';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.sport_result_log_no_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin raise exception 'HG_APPEND_ONLY: the review log is never changed' using errcode = '42501'; end $function$;

CREATE OR REPLACE FUNCTION horsegpt.service_purge_closed_accounts(p_limit integer DEFAULT 500)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_n int; v_gone uuid[];
begin
  if not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'delete_closed_accounts'), false) then
    return 0; -- switch off or missing: every closed account is kept
  end if;
  select array_agg(q.user_id) into v_gone from (
    select a.user_id from horsegpt.accounts a
    where a.status = 'closed' and a.reactivate_until <= now()
    order by a.reactivate_until limit greatest(1, least(coalesce(p_limit, 500), 5000))) q;
  -- What they own goes first, each in its own step: rows on it can name the same person twice, and the removal stopped on those.
  delete from horsegpt.animals an where an.owner_id = any (v_gone);
  delete from horsegpt.groups g where g.owner_id = any (v_gone);
  delete from horsegpt.profiles p where p.owner_id = any (v_gone);
  delete from auth.users u where u.id = any (v_gone);
  get diagnostics v_n = row_count;
  return v_n;
end $function$;
drop function if exists horsegpt._only_link_emptied(jsonb, jsonb, text);

do $required$
declare c record; v_empty boolean;
begin
  for c in select * from (values
    ('waiver_signatures', 'signer_user_id'),
    ('waiver_signatures', 'form_id'),
    ('waiver_signatures', 'profile_id'),
    ('client_contracts', 'client_user_id'),
    ('creator_earnings', 'creator_id'),
    ('learn_affiliate_earnings', 'affiliate_id'),
    ('learn_purchases', 'buyer_id'),
    ('learn_purchases', 'creator_id'),
    ('learn_memberships', 'member_id'),
    ('learn_memberships', 'creator_id'),
    ('sport_result_uploads', 'submitted_by')) v(home, col) loop
    execute format('select exists (select 1 from horsegpt.%I where %I is null)', c.home, c.col) into v_empty;
    if not v_empty then execute format('alter table horsegpt.%I alter column %I set not null', c.home, c.col); end if;
  end loop;
end $required$;
