-- Undo of 20261225230100_horsegpt_stallion_bookings.sql. Take the screens back first: they read this. The seasons, breeding rights and answers members wrote go with it. Bookings themselves stay.
CREATE OR REPLACE FUNCTION horsegpt.stallion_booking_request(p_stallion uuid, p_mare_animal uuid DEFAULT NULL::uuid, p_mare_name text DEFAULT NULL::text, p_mare_registry_id text DEFAULT NULL::text, p_method text DEFAULT NULL::text, p_season_year integer DEFAULT NULL::integer, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_name text; v_methods text[]; v_mare text; v_id uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.owner_id, a.name, sd.methods into v_owner, v_name, v_methods
  from horsegpt.stallion_details sd join horsegpt.animals a on a.id = sd.animal_id
  where sd.animal_id = p_stallion and sd.accepting_bookings and a.visibility = 'members' and a.hidden_at is null
    and horsegpt.account_active(a.owner_id) and not horsegpt.blocked_either(a.owner_id);
  if v_owner is null then raise exception 'HG_NOT_FOUND: this stallion is not taking bookings' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_OWN_STALLION: add bookings to your own stallion from his page' using errcode = '22023'; end if;
  if p_mare_animal is not null then
    if not horsegpt.can_edit_animal(p_mare_animal) then
      raise exception 'HG_NOT_FOUND: mare not found' using errcode = '42501';
    end if;
    select a.name into v_mare from horsegpt.animals a where a.id = p_mare_animal;
  else
    v_mare := nullif(left(btrim(coalesce(p_mare_name, '')), 120), '');
    if v_mare is null then raise exception 'HG_BAD_MARE: pick your mare or type her name' using errcode = '22023'; end if;
  end if;
  if p_method is not null and (p_method not in ('live_cover', 'fresh_cooled', 'frozen', 'ai_on_farm', 'embryo_transfer', 'icsi')
       or (cardinality(v_methods) > 0 and not p_method = any (v_methods))) then
    raise exception 'HG_BAD_METHOD: this stallion does not offer that method' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.breedings b where b.created_by = v_me and b.created_at > now() - interval '1 day') >= horsegpt.setting_int('stallion_bookings_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % booking requests a day; try again tomorrow', horsegpt.setting_int('stallion_bookings_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.breedings (season_year, mare_animal_id, mare_registry_id, mare_name, stallion_animal_id, stallion_name,
    method, status, notes, created_by)
  values (coalesce(p_season_year, extract(year from now())::int), p_mare_animal,
          nullif(left(btrim(coalesce(p_mare_registry_id, '')), 80), ''), v_mare, p_stallion, v_name, p_method, 'booked',
          nullif(left(btrim(coalesce(p_note, '')), 2000), ''), v_me)
  returning id into v_id;
  perform horsegpt.notify(v_owner, 'messages', 'breeding_request', 'New breeding request for ' || v_name,
                          coalesce(v_mare, 'A mare'), '/breeding/stallion/' || p_stallion, v_me, 'breeding', v_id);
  return v_id;
end $function$;
drop trigger if exists breedings_answer_guard on horsegpt.breedings;
drop policy if exists breedings_parent_select on horsegpt.breedings;
drop policy if exists stallion_semen_log_side_select on horsegpt.stallion_semen_log;
drop policy if exists stallion_semen_log_side_insert on horsegpt.stallion_semen_log;
alter table horsegpt.stallion_details drop column if exists about, drop column if exists mare_needs, drop column if exists shipping_note, drop column if exists collection_days, drop column if exists order_cutoff_hour, drop column if exists instant_booking, drop column if exists needs_contract, drop column if exists offspring_tag_rule;
alter table horsegpt.breedings drop column if exists asked_at, drop column if exists booking_state, drop column if exists booking_answer, drop column if exists answered_at, drop column if exists answered_by, drop column if exists mare_reg_number, drop column if exists rebreed_of, drop column if exists breeding_right_id;
drop table if exists horsegpt.breeding_rights;
drop table if exists horsegpt.stallion_seasons;
drop function if exists horsegpt.my_children_horses();
drop function if exists horsegpt.my_linked_children();
drop function if exists horsegpt.my_stallions();
drop function if exists horsegpt.breeding_bookings(uuid);
drop function if exists horsegpt.breeding_rebreed(uuid, int);
drop function if exists horsegpt.breeding_booking_withdraw(uuid);
drop function if exists horsegpt.breeding_booking_answer(uuid, text, text);
drop function if exists horsegpt.stallion_side_tell(uuid, text, text, text, text, uuid);
drop function if exists horsegpt.stallion_places_left(uuid, int);
drop function if exists horsegpt.stallion_booked(uuid, int, int);
drop function if exists horsegpt.guard_breeding_answer();
drop function if exists horsegpt.breeding_note_ok(uuid);
drop function if exists horsegpt.horses_by_reg_number(text[]);
drop function if exists horsegpt.breeding_horse_ok(uuid);
drop function if exists horsegpt.breeding_reg_numbers(uuid[]);
drop function if exists horsegpt.reg_number(uuid);
drop function if exists horsegpt.breeding_party(uuid);
drop function if exists horsegpt.stallion_side(uuid);
delete from core.graph_pathways where source_table in ('stallion_seasons', 'breeding_rights');
delete from core.node_sources where home_table in ('stallion_seasons', 'breeding_rights');
