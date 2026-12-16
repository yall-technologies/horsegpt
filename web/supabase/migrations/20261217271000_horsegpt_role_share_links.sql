-- Vet and farrier sharing (design row 167, Dec 16 2026).
--
-- 1. Per-role default access. A farrier must see hoof/farrier records without seeing vet and health records.
--    Until now the only lever was the health switch, and the farrier area is itself a "health" area, so a farrier
--    either saw everything medical or nothing. New column health_areas: health-type areas this person may see even
--    with the health switch off. Presets (the app shows them, the owner can still change them per invite):
--      vet      -> health switch ON  (all health areas)
--      farrier  -> health switch OFF, health_areas = {farrier}  (hoof care only)
--      others   -> unchanged
-- 2. Share link per role for ONE horse: the invitee email is now optional. Without an email the link is a one-time
--    link (7 days, first signed-in member who opens it, owner can turn it off). With an email it still only works
--    for that email, as before.
-- 3. horse_share_list / horse_share_remove so the horse owner can see and stop shares and open links.
--
-- UNDO: web/supabase/undo/UNDO_20261217271000_horsegpt_role_share_links.sql (restores the old functions and drops the column).

-- ---- columns -----------------------------------------------------------------
alter table horsegpt.barn_members add column if not exists health_areas text[] not null default '{}'
  check (health_areas <@ array['health', 'vaccines', 'farrier', 'dental', 'breeding']::text[]);
alter table horsegpt.care_invites add column if not exists health_areas text[] not null default '{}'
  check (health_areas <@ array['health', 'vaccines', 'farrier', 'dental', 'breeding']::text[]);
alter table horsegpt.horse_shares add column if not exists health_areas text[] not null default '{}'
  check (health_areas <@ array['health', 'vaccines', 'farrier', 'dental', 'breeding']::text[]);
alter table horsegpt.care_invites alter column invitee_email_hash drop not null;

-- ---- who can see what ----------------------------------------------------------
create or replace function horsegpt._horse_can(p_user uuid, p_animal uuid, p_area text, p_write boolean)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_owner uuid; v_farm uuid; v_sens text;
begin
  if p_user is null or p_animal is null or not horsegpt._active(p_user) then return false; end if;
  select an.owner_id, an.farm_id into v_owner, v_farm from horsegpt.animals an where an.id = p_animal;
  if not found then return false; end if;
  if v_owner = p_user then return true; end if;
  if exists (select 1 from horsegpt.blocks b where b.blocker = v_owner and b.blocked = p_user) then return false; end if;
  v_sens := horsegpt._area_sens(p_area);
  if exists (select 1 from horsegpt.horse_shares s
             where s.animal_id = p_animal and s.user_id = p_user and s.revoked_at is null
               and (s.expires_at is null or s.expires_at > now())
               and (v_sens <> 'health' or s.can_see_health or p_area = any (s.health_areas))
               and (v_sens <> 'money' or s.can_see_money)
               and (not p_write or s.can_edit)) then
    return true;
  end if;
  return exists (
    select 1 from (
      select bh.barn_id, bh.client_user_id, bh.billpayer_user_id
      from horsegpt.barn_horses bh where bh.animal_id = p_animal and bh.ended_on is null
      union all
      select v_farm, null::uuid, null::uuid where v_farm is not null) h
    join horsegpt.profiles p on p.id = h.barn_id
    where (p.owner_id = p_user and p.kind in ('farm', 'business'))
       or exists (
         select 1 from horsegpt.barn_members m
         where m.barn_id = h.barn_id and m.user_id = p_user and m.accepted_at is not null and m.removed_at is null
           and not exists (select 1 from horsegpt.blocks b where b.blocker = p.owner_id and b.blocked = p_user)
           and (m.acts_for_owner or (
             (case when m.role = 'client' then p_user in (h.client_user_id, h.billpayer_user_id)
                   else m.all_horses or p_animal = any (m.horse_ids) end)
             and (v_sens <> 'health' or m.can_see_health or p_area = any (m.health_areas))
             and (v_sens <> 'money' or m.can_see_money)
             and (not p_write or m.can_edit)))));
end $$;

-- The role presets, in one place, so the database and the app agree.
create or replace function horsegpt.role_default_health(p_role text)
returns boolean language sql immutable set search_path = '' as $$
  select p_role is distinct from 'farrier';
$$;
create or replace function horsegpt.role_default_health_areas(p_role text)
returns text[] language sql immutable set search_path = '' as $$
  select case when p_role = 'farrier' then array['farrier']::text[] else '{}'::text[] end;
$$;

-- ---- team list (adds health_areas) -------------------------------------------
drop function if exists horsegpt.barn_team(uuid);
create function horsegpt.barn_team(p_barn uuid)
returns table (member_id uuid, user_id uuid, display_name text, role text, can_see_health boolean, can_see_money boolean,
               can_edit boolean, all_horses boolean, horse_ids uuid[], acts_for_owner boolean, accepted_at timestamptz,
               health_areas text[])
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not horsegpt.barn_can(p_barn, 'team') then
    raise exception 'HG_NOT_ALLOWED: only the barn team sees the team list' using errcode = '42501';
  end if;
  return query
    select null::uuid, p.owner_id, a.first_name || ' ' || left(a.last_name, 1) || '.', 'owner', true, true, true, true,
           '{}'::uuid[], true, p.created_at, '{}'::text[]
    from horsegpt.profiles p join horsegpt.accounts a on a.user_id = p.owner_id where p.id = p_barn
    union all
    select m.id, m.user_id, a.first_name || ' ' || left(a.last_name, 1) || '.', m.role, m.can_see_health, m.can_see_money,
           m.can_edit, m.all_horses, m.horse_ids, m.acts_for_owner, m.accepted_at, m.health_areas
    from horsegpt.barn_members m join horsegpt.accounts a on a.user_id = m.user_id
    where m.barn_id = p_barn and m.removed_at is null and m.accepted_at is not null;
end $$;

-- ---- invites: optional email, role presets, health_areas ------------------------
drop function if exists horsegpt.care_invite_create(text, text, uuid, uuid, boolean, boolean, boolean, boolean, uuid[], text);
create function horsegpt.care_invite_create(p_email text, p_role text, p_barn uuid default null,
  p_animal uuid default null, p_can_see_health boolean default null, p_can_see_money boolean default false,
  p_can_edit boolean default false, p_all_horses boolean default true, p_horse_ids uuid[] default '{}',
  p_label text default null, p_health_areas text[] default null)
returns table (id uuid, code text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_email text := nullif(lower(btrim(coalesce(p_email, ''))), ''); v_id uuid; v_h uuid;
  v_health boolean; v_areas text[];
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (p_barn is null) = (p_animal is null) then
    raise exception 'HG_TARGET: invite to a barn or to one horse' using errcode = '22023';
  end if;
  -- Barn invites still need the person's email; a one-horse share link may leave it out (one-time link).
  if (v_email is null and p_barn is not null) or (v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'HG_BAD_EMAIL: type the email of the person you are inviting' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.care_invites i where i.created_by = v_me and i.created_at > now() - interval '1 day') >= 50 then
    raise exception 'HG_INVITE_LIMIT: 50 team invites a day; try again tomorrow' using errcode = '54000';
  end if;
  if p_health_areas is not null and not (p_health_areas <@ array['health', 'vaccines', 'farrier', 'dental', 'breeding']::text[]) then
    raise exception 'HG_BAD_AREA: pick health, vaccines, farrier, dental or breeding' using errcode = '22023';
  end if;
  v_health := coalesce(p_can_see_health, horsegpt.role_default_health(p_role));
  v_areas := case when v_health then '{}'::text[] else coalesce(p_health_areas, horsegpt.role_default_health_areas(p_role)) end;
  if p_barn is not null then
    if p_role not in ('manager', 'staff', 'client', 'vet', 'farrier', 'trainer') then
      raise exception 'HG_BAD_ROLE: pick manager, staff, client, vet, farrier or trainer' using errcode = '22023';
    end if;
    if not horsegpt._barn_access(v_me, p_barn, 'manage') then
      raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager can invite' using errcode = '42501';
    end if;
    if (coalesce(p_can_see_money, false) or p_role = 'manager') and not horsegpt._barn_access(v_me, p_barn, 'owner') then
      raise exception 'HG_OWNER_ONLY: only the barn owner can give money access or add a manager' using errcode = '42501';
    end if;
    foreach v_h in array coalesce(p_horse_ids, '{}') loop
      if not horsegpt.animal_in_barn(v_h, p_barn) then
        raise exception 'HG_NOT_AT_BARN: every horse must be at this barn' using errcode = '22023';
      end if;
    end loop;
  else
    if not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me) then
      raise exception 'HG_NOT_ALLOWED: only the horse owner can share this horse' using errcode = '42501';
    end if;
    if p_role not in ('vet', 'farrier', 'trainer', 'family', 'staff', 'client', 'manager', 'other') then
      raise exception 'HG_BAD_ROLE: pick a role' using errcode = '22023';
    end if;
  end if;
  insert into horsegpt.care_invites (barn_id, animal_id, role, can_see_health, can_see_money, can_edit, all_horses,
                                     horse_ids, label, invitee_email_hash, created_by, health_areas)
  values (p_barn, p_animal, p_role, v_health, coalesce(p_can_see_money, false),
          coalesce(p_can_edit, false), case when p_role = 'client' then false else coalesce(p_all_horses, true) end,
          coalesce(p_horse_ids, '{}'), nullif(left(btrim(coalesce(p_label, '')), 80), ''),
          case when v_email is null then null else horsegpt.email_hash(v_email) end, v_me, v_areas)
  returning care_invites.id into v_id;
  return query select i.id, i.code, i.expires_at from horsegpt.care_invites i where i.id = v_id;
end $$;

-- What the accept screen shows: to the invited email, or to any signed-in member for an open one-time link.
-- Also says what the role will see (health / health_areas / money / edit) so the invitee knows before joining.
drop function if exists horsegpt.care_invite_peek(text);
create function horsegpt.care_invite_peek(p_code text)
returns table (target text, target_name text, role text, inviter_name text, status text,
               can_see_health boolean, can_see_money boolean, can_edit boolean, health_areas text[])
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_inv horsegpt.care_invites%rowtype; v_email text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_inv from horsegpt.care_invites i where i.code = p_code;
  select u.email into v_email from auth.users u where u.id = (select auth.uid());
  if v_inv.id is null
     or (v_inv.invitee_email_hash is not null and v_inv.invitee_email_hash <> horsegpt.email_hash(coalesce(v_email, ''))) then
    return query select 'none'::text, null::text, null::text, null::text, 'unknown'::text,
                        null::boolean, null::boolean, null::boolean, null::text[];
    return;
  end if;
  return query
    select case when v_inv.barn_id is not null then 'barn' else 'horse' end,
           coalesce((select p.name from horsegpt.profiles p where p.id = v_inv.barn_id),
                    (select coalesce(an.barn_name, an.name) from horsegpt.animals an where an.id = v_inv.animal_id)),
           v_inv.role,
           (select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt.accounts a where a.user_id = v_inv.created_by),
           case when v_inv.revoked_at is not null then 'revoked' when v_inv.used_at is not null then 'used'
                when v_inv.expires_at < now() then 'expired' else 'ok' end,
           v_inv.can_see_health, v_inv.can_see_money, v_inv.can_edit, v_inv.health_areas;
end $$;

create or replace function horsegpt.care_invite_accept(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_inv horsegpt.care_invites%rowtype; v_email text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_inv from horsegpt.care_invites i where i.code = p_code for update;
  if not found or v_inv.revoked_at is not null or v_inv.used_at is not null or v_inv.expires_at < now() then
    raise exception 'HG_INVITE_INVALID: this invite link is used, expired or turned off' using errcode = '22023';
  end if;
  select u.email into v_email from auth.users u where u.id = v_me;
  if v_inv.invitee_email_hash is not null and v_inv.invitee_email_hash <> horsegpt.email_hash(coalesce(v_email, '')) then
    raise exception 'HG_INVITE_EMAIL: this invite is for a different email address' using errcode = '42501';
  end if;
  if v_inv.barn_id is not null then
    if exists (select 1 from horsegpt.profiles p where p.id = v_inv.barn_id and p.owner_id = v_me) then
      raise exception 'HG_OWN_BARN: you already own this barn' using errcode = '22023';
    end if;
    insert into horsegpt.barn_members (barn_id, user_id, role, can_see_health, can_see_money, can_edit, all_horses,
                                       horse_ids, invited_by, invited_at, accepted_at, health_areas)
    values (v_inv.barn_id, v_me, v_inv.role, v_inv.can_see_health, v_inv.can_see_money, v_inv.can_edit,
            v_inv.all_horses, v_inv.horse_ids, v_inv.created_by, v_inv.created_at, now(), v_inv.health_areas)
    on conflict (barn_id, user_id) do update
      set role = excluded.role, can_see_health = excluded.can_see_health, can_see_money = excluded.can_see_money,
          can_edit = excluded.can_edit, all_horses = excluded.all_horses, horse_ids = excluded.horse_ids,
          invited_by = excluded.invited_by, accepted_at = now(), removed_at = null, acts_for_owner = false,
          health_areas = excluded.health_areas;
    if v_inv.role = 'client' and cardinality(v_inv.horse_ids) > 0 then
      update horsegpt.barn_horses bh
         set client_user_id = coalesce(bh.client_user_id, v_me), billpayer_user_id = coalesce(bh.billpayer_user_id, v_me)
       where bh.barn_id = v_inv.barn_id and bh.animal_id = any (v_inv.horse_ids);
    end if;
  else
    if exists (select 1 from horsegpt.animals a where a.id = v_inv.animal_id and a.owner_id = v_me) then
      raise exception 'HG_OWN_HORSE: you already own this horse' using errcode = '22023';
    end if;
    insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health, can_see_money, can_edit, granted_by, health_areas)
    values (v_inv.animal_id, v_me, v_inv.role, v_inv.can_see_health, v_inv.can_see_money, v_inv.can_edit, v_inv.created_by,
            v_inv.health_areas)
    on conflict (animal_id, user_id) do update
      set role = excluded.role, can_see_health = excluded.can_see_health, can_see_money = excluded.can_see_money,
          can_edit = excluded.can_edit, granted_by = excluded.granted_by, revoked_at = null, expires_at = null,
          health_areas = excluded.health_areas;
  end if;
  update horsegpt.care_invites set used_by = v_me, used_at = now() where id = v_inv.id;
  return jsonb_build_object('barn_id', v_inv.barn_id, 'animal_id', v_inv.animal_id, 'role', v_inv.role);
end $$;

-- Change a team member (adds health_areas).
drop function if exists horsegpt.barn_member_update(uuid, text, boolean, boolean, boolean, boolean, uuid[], boolean);
create function horsegpt.barn_member_update(p_member uuid, p_role text default null,
  p_can_see_health boolean default null, p_can_see_money boolean default null, p_can_edit boolean default null,
  p_all_horses boolean default null, p_horse_ids uuid[] default null, p_acts_for_owner boolean default null,
  p_health_areas text[] default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); m horsegpt.barn_members%rowtype; v_owner boolean; v_true_owner boolean;
begin
  select * into m from horsegpt.barn_members where id = p_member for update;
  if not found or not horsegpt._barn_access(v_me, m.barn_id, 'manage') or m.user_id = v_me then
    raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager can change the team' using errcode = '42501';
  end if;
  v_owner := horsegpt._barn_access(v_me, m.barn_id, 'owner');
  v_true_owner := exists (select 1 from horsegpt.profiles p where p.id = m.barn_id and p.owner_id = v_me);
  if not v_owner and (m.role = 'manager' or m.acts_for_owner or p_role = 'manager'
                      or (p_can_see_money is not null and p_can_see_money <> m.can_see_money)) then
    raise exception 'HG_OWNER_ONLY: only the barn owner can change managers or money access' using errcode = '42501';
  end if;
  if p_acts_for_owner is not null and p_acts_for_owner <> m.acts_for_owner and not v_true_owner then
    raise exception 'HG_OWNER_ONLY: only the barn owner can let someone act for them' using errcode = '42501';
  end if;
  if p_role is not null and p_role not in ('manager', 'staff', 'client', 'vet', 'farrier', 'trainer') then
    raise exception 'HG_BAD_ROLE: pick a role' using errcode = '22023';
  end if;
  if p_health_areas is not null and not (p_health_areas <@ array['health', 'vaccines', 'farrier', 'dental', 'breeding']::text[]) then
    raise exception 'HG_BAD_AREA: pick health, vaccines, farrier, dental or breeding' using errcode = '22023';
  end if;
  update horsegpt.barn_members
     set role = coalesce(p_role, role), can_see_health = coalesce(p_can_see_health, can_see_health),
         can_see_money = coalesce(p_can_see_money, can_see_money), can_edit = coalesce(p_can_edit, can_edit),
         all_horses = coalesce(p_all_horses, all_horses), horse_ids = coalesce(p_horse_ids, horse_ids),
         acts_for_owner = coalesce(p_acts_for_owner, acts_for_owner),
         health_areas = coalesce(p_health_areas, health_areas)
   where id = p_member;
end $$;

-- ---- the horse owner's share list -------------------------------------------------
-- People this horse is shared with (one-horse shares) and its open share links. Owner only.
create or replace function horsegpt.horse_share_list(p_animal uuid)
returns table (kind text, id text, display_name text, role text, can_see_health boolean, can_see_money boolean,
               can_edit boolean, health_areas text[], for_email boolean, created_at timestamptz, expires_at timestamptz,
               code text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid());
begin
  if not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me) then
    raise exception 'HG_NOT_ALLOWED: only the horse owner sees who it is shared with' using errcode = '42501';
  end if;
  return query
    select 'share'::text, s.user_id::text, coalesce(a.first_name || ' ' || left(a.last_name, 1) || '.', 'Member'), s.role,
           s.can_see_health, s.can_see_money, s.can_edit, s.health_areas, true, s.created_at, s.expires_at, null::text
    from horsegpt.horse_shares s left join horsegpt.accounts a on a.user_id = s.user_id
    where s.animal_id = p_animal and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())
    union all
    select 'link', i.id::text, coalesce(i.label, 'Share link'), i.role, i.can_see_health, i.can_see_money, i.can_edit,
           i.health_areas, i.invitee_email_hash is not null, i.created_at, i.expires_at, i.code
    from horsegpt.care_invites i
    where i.animal_id = p_animal and i.used_at is null and i.revoked_at is null and i.expires_at > now()
    order by 10 desc;
end $$;

-- Stop sharing: removes a person's one-horse share, or turns off an unused share link. Owner only.
create or replace function horsegpt.horse_share_remove(p_animal uuid, p_kind text, p_id text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me) then
    raise exception 'HG_NOT_ALLOWED: only the horse owner can stop sharing' using errcode = '42501';
  end if;
  if p_kind = 'share' then
    update horsegpt.horse_shares set revoked_at = now() where animal_id = p_animal and user_id = p_id::uuid and revoked_at is null;
  elsif p_kind = 'link' then
    update horsegpt.care_invites set revoked_at = now() where animal_id = p_animal and id = p_id::uuid and revoked_at is null;
  else
    raise exception 'HG_BAD_KIND: share or link' using errcode = '22023';
  end if;
end $$;

-- ---- grants (same pattern as the barn care migration) --------------------------------
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f, p.proname from pg_proc p
           where p.pronamespace = 'horsegpt'::regnamespace
             and p.proname in ('barn_team', 'care_invite_create', 'care_invite_peek', 'care_invite_accept', 'barn_member_update',
                               'horse_share_list', 'horse_share_remove', 'role_default_health', 'role_default_health_areas', '_horse_can') loop
    execute format('revoke all on function %s from public, anon, authenticated', r.f);
    if r.proname <> '_horse_can' then execute format('grant execute on function %s to authenticated', r.f); end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', r.f);
    end if;
  end loop;
end $$;
