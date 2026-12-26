-- Facts an owner can't quietly change once their horse is tied to its registry record. Which facts lock is one Admin list, and it starts empty, so nothing locks until the Owner picks.
-- Undo: web/supabase/undo/UNDO_20261225119300_horsegpt_horse_locked_facts.sql
-- A locked fact is put right by a claim with proof ("This is wrong"). When staff decide the claim is right, the horse changes with it.
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_locked_facts', '""'::jsonb, false, true, 'Facts that lock once a horse is tied to its registry record, with commas between. Pick from: Registered name, Foaling date, Breed, Color, Sex, Sire, Dam, Registry record. The registry record locks along with any of them. Empty: nothing locks. A blank can always be filled in.', 'text', null, null, 200, false, 'Horse facts that lock', 'Horses', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind, jsonb_build_object('max_length', s.max_length), s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s where s.key = 'horse_locked_facts'
on conflict (key) do nothing;

-- The boxes that are locked on one horse. None while it has no registry record. The record itself locks with any other fact, because the lock rests on it.
create or replace function horsegpt.horse_locked(p_animal uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(f.col order by f.col), '{}'::text[])
    from (values ('registered name', 'name'), ('foaling date', 'foal_year'), ('foaling date', 'foaled_on'), ('breed', 'breed'), ('color', 'color'), ('sex', 'sex'), ('sire', 'sire'), ('dam', 'dam'), ('registry record', 'registry_ref')) f(said, col)
    cross join (select coalesce(array_agg(lower(btrim(x.w))), '{}') as picked from horsegpt.system_settings s, unnest(string_to_array(s.value #>> '{}', ',')) x(w) where s.key = 'horse_locked_facts') l
   where (f.said = any (l.picked) or (f.col = 'registry_ref' and l.picked && array['registered name', 'foaling date', 'breed', 'color', 'sex', 'sire', 'dam']))
     and exists (select 1 from horsegpt.animals a where a.id = p_animal and a.registry_ref is not null);
$$;
revoke all on function horsegpt.horse_locked(uuid) from public, anon, authenticated;
grant execute on function horsegpt.horse_locked(uuid) to authenticated, service_role;

-- True for our own loaders, staff, a merge, and a claim staff said yes to.
create or replace function horsegpt.horse_lock_passes()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is null or horsegpt.is_admin() or coalesce(current_setting('horsegpt.merging', true), '') = 'on' or coalesce(current_setting('horsegpt.claim_decided', true), '') = 'on';
$$;
revoke all on function horsegpt.horse_lock_passes() from public, anon, authenticated;

create or replace function horsegpt.guard_horse_locked()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_col text;
begin
  if old.registry_ref is null or horsegpt.horse_lock_passes() then return new; end if;
  select c into v_col from unnest(horsegpt.horse_locked(old.id)) c
   where coalesce(to_jsonb(old) ->> c, '') <> '' and (to_jsonb(new) ->> c) is distinct from (to_jsonb(old) ->> c) limit 1;
  if v_col is not null then raise exception 'HG_LOCKED: % is locked; send a claim with proof', v_col using errcode = '42501'; end if;
  return new;
end $$;
revoke all on function horsegpt.guard_horse_locked() from public, anon, authenticated;
create trigger animals_guard_locked before update of name, foal_year, foaled_on, breed, color, sex, sire, dam, registry_ref on horsegpt.animals for each row execute function horsegpt.guard_horse_locked();

-- The pedigree says the same sire and dam as the horse, so it follows the same lock. Tying the same name to its record is still fine.
create or replace function horsegpt.guard_horse_locked_parent()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_animal uuid := case when tg_op = 'DELETE' then old.animal_id else new.animal_id end; v_side text := case when tg_op = 'DELETE' then old.side else new.side end; v_has text;
begin
  if v_side in ('sire', 'dam') and not horsegpt.horse_lock_passes() and v_side = any (horsegpt.horse_locked(v_animal)) then
    select case v_side when 'sire' then a.sire else a.dam end into v_has from horsegpt.animals a where a.id = v_animal;
    if coalesce(v_has, '') <> '' and (tg_op = 'DELETE' or lower(btrim(new.parent_name)) is distinct from lower(btrim(v_has))) then
      raise exception 'HG_LOCKED: % is locked; send a claim with proof', v_side using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function horsegpt.guard_horse_locked_parent() from public, anon, authenticated;
create trigger animal_parentage_guard_locked before insert or update or delete on horsegpt.animal_parentage for each row execute function horsegpt.guard_horse_locked_parent();

-- Staff decided a claim about a locked fact is right: the horse is changed as the claim asked. Claims about anything else work as they did.
create or replace function horsegpt.horse_claim_applied()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_locked text[]; v_said text := btrim(new.suggested_value); v_year int;
begin
  if new.target_kind <> 'animal' or new.target_id !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' or v_said = '' then return null; end if;
  v_id := new.target_id::uuid; v_locked := horsegpt.horse_locked(v_id);
  if cardinality(v_locked) = 0 then return null; end if;
  perform set_config('horsegpt.claim_decided', 'on', true);
  if new.field in ('sire', 'dam') and new.field = any (v_locked) then
    update horsegpt.animals a set sire = case when new.field = 'sire' then left(v_said, 120) else a.sire end, dam = case when new.field = 'dam' then left(v_said, 120) else a.dam end where a.id = v_id;
    update horsegpt.animal_parentage t set parent_name = left(v_said, 120), parent_animal_id = null, parent_registry_id = null, source_ref = null
     where t.animal_id = v_id and t.side = new.field and lower(btrim(t.parent_name)) is distinct from lower(v_said);
  elsif new.field = 'registered_name' and 'name' = any (v_locked) then update horsegpt.animals a set name = left(v_said, 120) where a.id = v_id;
  elsif new.field = 'breed' and 'breed' = any (v_locked) then update horsegpt.animals a set breed = left(v_said, 60) where a.id = v_id;
  elsif new.field = 'color' and 'color' = any (v_locked) then update horsegpt.animals a set color = left(v_said, 40) where a.id = v_id;
  elsif new.field = 'sex' and 'sex' = any (v_locked) then
    if lower(v_said) not in ('mare', 'gelding', 'stallion', 'filly', 'colt') then raise exception 'HG_BAD_VALUE: the claim has to say mare, gelding, stallion, filly or colt' using errcode = '22023'; end if;
    update horsegpt.animals a set sex = lower(v_said) where a.id = v_id;
  elsif new.field = 'foaled' and 'foal_year' = any (v_locked) then
    if v_said !~ '^(19|20)[0-9]{2}(-[0-9]{2}-[0-9]{2})?$' then raise exception 'HG_BAD_VALUE: the claim has to say a year, or a day like 2019-04-02' using errcode = '22023'; end if;
    v_year := left(v_said, 4)::int;
    update horsegpt.animals a set foal_year = v_year, foaled_on = case when length(v_said) > 4 then v_said::date when extract(year from a.foaled_on) = v_year then a.foaled_on end where a.id = v_id;
  elsif new.field = 'record' and 'registry_ref' = any (v_locked) then update horsegpt.animals a set registry_ref = null where a.id = v_id;
  end if;
  perform set_config('horsegpt.claim_decided', '', true);
  return null;
end $$;
revoke all on function horsegpt.horse_claim_applied() from public, anon, authenticated;
create trigger data_fixes_put_right after update of status on horsegpt.data_fixes for each row when (new.status in ('accepted', 'done') and old.status not in ('accepted', 'done')) execute function horsegpt.horse_claim_applied();
