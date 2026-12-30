-- Small repair to horse records. Adds one function and one trigger, replaces one function. Changes no saved row.
-- NOT APPLIED: waits for the owner's go by name. Undo: supabase/undo/UNDO_20261226169913_horsegpt_horse_small_repair.sql

create function horsegpt.horse_claim_kept()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.claim_token is not null or new.claim_status is distinct from 'claimed' then
        raise exception 'HG_CLAIM_FIELDS: a horse''s claim is not set by hand' using errcode = '42501';
      end if;
    elsif new.claim_token is distinct from old.claim_token or new.claim_status is distinct from old.claim_status then
      raise exception 'HG_CLAIM_FIELDS: a horse''s claim is not set by hand' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'UPDATE' then
    if new.owner_id is distinct from old.owner_id then
      if new.claim_token is not distinct from old.claim_token then new.claim_token := null; end if;
      if new.claim_status = 'unclaimed' and old.claim_status = 'unclaimed' then new.claim_status := 'claimed'; end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function horsegpt.horse_claim_kept() from public, anon, authenticated;
create trigger animals_claim_kept before insert or update on horsegpt.animals
  for each row execute function horsegpt.horse_claim_kept();

CREATE OR REPLACE FUNCTION horsegpt.lane3_hydrate_on_claim(p_member uuid, p_animal uuid, p_token text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_count integer := 0;
  v_home record;
  v_uid uuid := (select auth.uid());
  v_role text := coalesce(auth.role(), '');
  v_owner uuid;
  v_claim text;
  v_token text;
begin
  select a.owner_id, a.claim_status, a.claim_token into v_owner, v_claim, v_token
    from horsegpt.animals a where a.id = p_animal;
  if v_owner is null and v_claim is null then
    raise exception 'Horse not found' using errcode = '42501';
  end if;
  if v_role <> 'service_role' then
    if v_uid is null or p_member is distinct from v_uid then
      raise exception 'Claim must be for the signed-in member' using errcode = '42501';
    end if;
    if v_owner is distinct from v_uid
       and not (v_token is not null and p_token is not null and v_token = p_token and coalesce(v_claim, 'unclaimed') = 'unclaimed'
                and (v_owner is null or exists (select 1 from horsegpt.admins s where s.user_id = v_owner))) then
      raise exception 'Only the owner or a matching claim token can hydrate this horse' using errcode = '42501';
    end if;
    if exists (
      select 1 from ident.things t
       where t.thing_uuid = p_animal
         and t.claim_status in ('claimed', 'pending_verification', 'disputed')
         and t.owner_user_id is distinct from v_uid
    ) then
      raise exception 'Profile already claimed' using errcode = '42501';
    end if;
  end if;
  perform set_config('horsegpt.allow_transfer', 'on', true);
  update horsegpt.animals
     set owner_id = p_member, claim_status = 'claimed'
   where id = p_animal
     and (owner_id is not distinct from p_member or owner_id is null or claim_status = 'unclaimed');
  perform set_config('horsegpt.allow_transfer', 'off', true);
  insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values (p_animal, 'animal', 'horse', 'horsegpt.animals', p_animal::text, 'claimed', p_member)
  on conflict (thing_uuid) do update
    set claim_status = 'claimed', owner_user_id = excluded.owner_user_id
    where ident.things.owner_user_id is null
       or ident.things.owner_user_id is not distinct from excluded.owner_user_id
       or ident.things.claim_status = 'unclaimed';
  for v_home in select app_key from horsegpt.lane3_app_homes where status = 'active' loop
    v_count := v_count + 1;
  end loop;
  insert into horsegpt.lane3_circle_members (owner_id, circle_id, animal_id)
  select p_member, c.id, p_animal from horsegpt.lane3_circles c where c.status = 'active'
  on conflict do nothing;
  return v_count;
end $function$;
