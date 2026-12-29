-- Undo of 20261226160200_horsegpt_health_reading.sql. Records an owner kept to themselves show again to everybody the horse is shared with.
drop policy if exists care_record_history_owner_choice on horsegpt.care_record_history;
drop policy if exists feed_plans_owner_choice on horsegpt.feed_plans;
drop policy if exists medication_plans_owner_choice on horsegpt.medication_plans;
drop policy if exists care_records_owner_choice on horsegpt.care_records;
create or replace function horsegpt.can_see_record_file(p_name text)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from horsegpt.uploads u where u.file_path = p_name and horsegpt.can_see_upload(u.id));
$$;
drop function if exists horsegpt.health_file_kept(uuid, text, uuid);
drop function if exists horsegpt.health_report_to_share(uuid, date, date);
drop function if exists horsegpt.health_papers_badge(uuid);
drop function if exists horsegpt.health_good_coggins(uuid);
drop function if exists horsegpt.health_open_records(uuid);
-- Event check-in's own rule as it was (20261225139930).
create or replace function horsegpt.coggins_standing(p_horse uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id
    from (select r.id, r.occurred_on, r.details ->> 'result' as said,
                 coalesce(r.expires_on, r.next_due_on, (r.occurred_on + interval '12 months')::date) as until
            from horsegpt.care_records r
           where r.animal_id = p_horse and r.kind = 'coggins'
           order by r.occurred_on desc, r.created_at desc
           limit 1) c
   where horsegpt.coggins_plain_negative(c.said) and c.until >= current_date
     and c.occurred_on <= current_date + 1; -- a day ahead is still today in some time zones
$$;
CREATE OR REPLACE FUNCTION horsegpt._horse_can(p_user uuid, p_animal uuid, p_area text, p_write boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.horse_share_list(p_animal uuid)
 RETURNS TABLE(kind text, id text, display_name text, role text, can_see_health boolean, can_see_money boolean, can_edit boolean, health_areas text[], for_email boolean, created_at timestamp with time zone, expires_at timestamp with time zone, code text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;
drop function if exists horsegpt.health_history_shown(uuid, uuid, text, jsonb);
drop function if exists horsegpt.health_kept(uuid, text, text, boolean);
drop function if exists horsegpt.health_closed(uuid, text);
drop function if exists horsegpt.health_group(text, text);
CREATE OR REPLACE FUNCTION horsegpt.listing_shared_records(p_listing uuid)
 RETURNS TABLE(section text, id uuid, kind text, title text, on_date date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with l as (
    select li.animal_id from horsegpt.listings li
    where li.id = p_listing and li.share_records and li.animal_id is not null and horsegpt.is_member()
      and (li.status = 'active' and li.expires_at > now() or li.seller_id = (select auth.uid()))
  )
  (select 'health'::text, c.id, c.kind, coalesce(c.title, c.kind), c.occurred_on
     from horsegpt.care_records c join l on l.animal_id = c.animal_id
    where c.area_code in ('health', 'vaccines', 'farrier', 'dental', 'breeding')
    order by c.occurred_on desc nulls last limit 200)
  union all
  (select 'file'::text, u.id, coalesce(u.kind_detected, u.kind_hint), coalesce(u.title, u.file_name, 'File'), u.created_at::date
     from horsegpt.uploads u join l on l.animal_id = u.animal_id
    where u.status <> 'undone'
    order by u.created_at desc limit 200);
$function$;

