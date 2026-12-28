-- Who sees a health record: an owner can keep a whole group or one record to themselves, or open a group to members or everybody.
-- Nothing changes until an owner picks something. Undo: supabase/undo/UNDO_20261226160200_horsegpt_health_reading.sql

-- Which of the owner's groups a record belongs to. Records in no group follow the horse's sharing only.
create function horsegpt.health_group(p_area text, p_kind text)
returns text language sql stable security definer set search_path = '' as $$
  select case when p_kind = 'medication_dose' then 'regimens'
              when p_kind in ('coggins', 'health_certificate', 'equine_passport') then 'papers'
              when p_area = 'feed' then 'feed'
              when horsegpt._area_sens(p_area) = 'health' then 'medical' end;
$$;

-- True when the owner keeps this group to themselves and the person asking isn't them or their parent.
create function horsegpt.health_closed(p_animal uuid, p_group text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_animal is not null and p_group is not null and horsegpt.horse_field_audience(p_animal, p_group) = 'owner'
     and not horsegpt.horse_owner_or_parent(p_animal);
$$;

-- True when the owner keeps this record to themselves, by its own box or by its group, whoever is asking.
create function horsegpt.health_kept(p_animal uuid, p_area text, p_kind text, p_only_me boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_only_me, false) or coalesce(horsegpt.horse_field_audience(p_animal, horsegpt.health_group(p_area, p_kind)) = 'owner', false);
$$;

-- What a record said before shows only when that copy may be seen and so may the record as it is now, or as it was when it was taken off.
create function horsegpt.health_history_shown(p_record uuid, p_animal uuid, p_area text, p_before jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.horse_owner_or_parent(p_animal) or not (
    horsegpt.health_kept(p_animal, p_area, p_before ->> 'kind', (p_before ->> 'only_me')::boolean)
    or coalesce((select horsegpt.health_kept(r.animal_id, r.area_code, r.kind, r.only_me) from horsegpt.care_records r where r.id = p_record),
                (select horsegpt.health_kept(h.animal_id, h.area_code, h.before ->> 'kind', (h.before ->> 'only_me')::boolean)
                   from horsegpt.care_record_history h where h.record_id = p_record and h.action = 'removed' order by h.changed_at desc limit 1), false));
$$;

-- Added on top of the rules already there: they can only hide more, never show more. Whoever wrote a record always sees it.
create policy care_records_owner_choice on horsegpt.care_records as restrictive for select to authenticated
  using (created_by = (select auth.uid()) or animal_id is null
         or ((not only_me or horsegpt.horse_owner_or_parent(animal_id)) and not horsegpt.health_closed(animal_id, horsegpt.health_group(area_code, kind))));
create policy medication_plans_owner_choice on horsegpt.medication_plans as restrictive for select to authenticated
  using (created_by = (select auth.uid()) or not horsegpt.health_closed(animal_id, 'regimens'));
create policy feed_plans_owner_choice on horsegpt.feed_plans as restrictive for select to authenticated
  using (created_by = (select auth.uid()) or not horsegpt.health_closed(animal_id, 'feed'));
create policy care_record_history_owner_choice on horsegpt.care_record_history as restrictive for select to authenticated
  using (written_by = (select auth.uid()) or animal_id is null or horsegpt.health_history_shown(record_id, animal_id, area_code, before));

-- What an owner opened to members or everybody: what kind, when and the result. Never the title somebody typed, notes, names, cost or files, and never a record marked "only me".
create function horsegpt.health_open_records(p_animal uuid)
returns table (id uuid, group_key text, kind text, kind_name text, occurred_on date, next_due_on date, expires_on date, result text)
language sql stable security definer set search_path = '' as $$
  with g as (
    select k.key from (values ('medical'), ('regimens'), ('feed'), ('papers')) k (key)
     where horsegpt.flag_on('health_open_groups') and horsegpt.horse_field_audience(p_animal, k.key) in ('members', 'public') and horsegpt.horse_field_allowed(p_animal, k.key))
  select r.id, g.key, r.kind, k.name, r.occurred_on, r.next_due_on, r.expires_on, nullif(left(coalesce(r.details ->> 'result', ''), 80), '')
    from horsegpt.care_records r join horsegpt.care_record_kinds k on k.kind = r.kind join g on g.key = horsegpt.health_group(r.area_code, r.kind)
   where r.animal_id = p_animal and not r.only_me
   order by r.occurred_on desc, r.created_at desc limit horsegpt.setting_int('health_records_shown', 50);
$$;

-- The report as it goes out through a link: what care_report returns, without the records marked "only me".
create function horsegpt.health_report_to_share(p_animal uuid, p_from date default null, p_to date default null)
returns table (occurred_on date, area_name text, kind_name text, title text, details jsonb, provider_name text, next_due_on date, expires_on date, file_paths text[])
language sql stable set search_path = '' as $$
  select r.occurred_on, ma.name, k.name, r.title, r.details, p.name, r.next_due_on, r.expires_on, r.file_paths
    from horsegpt.care_records r
    join horsegpt.management_areas ma on ma.code = r.area_code
    join horsegpt.care_record_kinds k on k.kind = r.kind
    left join horsegpt.providers p on p.id = r.provider_id
   where r.animal_id = p_animal and not r.only_me
     and r.occurred_on between coalesce(p_from, '1900-01-01'::date) and coalesce(p_to, '2999-12-31'::date)
   order by r.occurred_on desc, ma.sort;
$$;

-- The newest answer from the lab, when it says negative. A test still at the lab leaves the last answer standing, but only when it says nothing else (the same words as isWaiting in web/lib/vaccines.ts: change both together); a blank, suspect, possible, hoped-for, retest or rejected one doesn't.
create function horsegpt.health_good_coggins(p_animal uuid)
returns table (id uuid, occurred_on date, until date) language sql stable security definer set search_path = '' as $$
  select x.id, x.occurred_on, x.until
    from (select r.id, r.occurred_on, w.said,
                 coalesce(r.expires_on, r.next_due_on, (r.occurred_on + make_interval(months => horsegpt.setting_int('daysheet_coggins_months', 12)))::date) as until
            from horsegpt.care_records r
            cross join lateral (select regexp_replace(translate(coalesce(r.details ->> 'result', ''), 'áéíóúüÁÉÍÓÚÜ', 'aeiouuAEIOUU'), '\m(non[\s-]?|un)reactive\M', 'negative', 'gi') as said) w
           where r.animal_id = p_animal and r.kind = 'coggins'
             and (w.said !~* '\m(wait(ing)?|pending)\M'
                  or regexp_replace(w.said, '\m(wait(ing)?|pending|await(ing)?|still|yet|on|for|from|at|to|in|by|the|a|is|are|it|come|back|sent|drawn|blood|state|vet|labs?|laboratory|results?|tests?|coggins|eia|agid|elisa)\M', '', 'gi') ~ '[^\s.,;:()/-]')
           order by r.occurred_on desc, r.created_at desc limit 1) x
   where x.said ~* '\mneg(ative)?\M' and x.said !~* '\m(pos|not|non|never|prob|should|maybe|may be|might|likely|think)\M|posit|\mpos[aeo]?tiv|reactiv|inconclus|indetermina|equivocal|undetermined|uncertain|unclear|suspect|sospech|dudos|invalid|retest|pending|\mwait'
     and x.said !~* '\m(possib|posib|probab|presum|hope|hoping|await|expect|assum|esper|quiza|todav|pendiente|creo|debe)|\ma[uú]n\M|tal vez|a lo mejor|n[''’]t\M|\?|\m(no|nunca)\s+(\w+\s+){0,3}neg';
$$;

-- "Papers current": yes only while that answer hasn't run out. It never says a horse's papers are out of date.
create function horsegpt.health_papers_badge(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.horse_field_allowed(p_animal, 'papers_badge') and exists (select 1 from horsegpt.health_good_coggins(p_animal) g where g.until >= current_date);
$$;

-- A photo on a health record opens for whoever may see that record, when its owner filed it on the same horse for the horse's people.
create or replace function horsegpt.can_see_record_file(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.uploads u where u.file_path = p_name and (horsegpt.can_see_upload(u.id)
    or (u.visibility = 'team' and u.status <> 'undone' and u.animal_id is not null and horsegpt.is_member() and exists (
      select 1 from horsegpt.care_records r where r.animal_id = u.animal_id and p_name = any(r.file_paths)
         and (r.created_by = (select auth.uid()) or horsegpt.horse_owner_or_parent(r.animal_id)
              or (horsegpt.can_see_horse(r.animal_id, r.area_code) and not r.only_me and not horsegpt.health_closed(r.animal_id, horsegpt.health_group(r.area_code, r.kind))))))));
$$;

-- An ad that shows a horse's records leaves out the ones its owner keeps to themselves.
create or replace function horsegpt.listing_shared_records(p_listing uuid)
returns table (section text, id uuid, kind text, title text, on_date date)
language sql stable security definer set search_path = '' as $$
  with l as (
    select li.animal_id from horsegpt.listings li
    where li.id = p_listing and li.share_records and li.animal_id is not null and horsegpt.is_member()
      and (li.status = 'active' and li.expires_at > now() or li.seller_id = (select auth.uid()))
  )
  (select 'health'::text, c.id, c.kind, coalesce(c.title, c.kind), c.occurred_on
     from horsegpt.care_records c join l on l.animal_id = c.animal_id
    where c.area_code in ('health', 'vaccines', 'farrier', 'dental', 'breeding') and not horsegpt.health_kept(c.animal_id, c.area_code, c.kind, c.only_me)
    order by c.occurred_on desc nulls last limit 200)
  union all
  (select 'file'::text, u.id, coalesce(u.kind_detected, u.kind_hint), coalesce(u.title, u.file_name, 'File'), u.created_at::date
     from horsegpt.uploads u join l on l.animal_id = u.animal_id
    where u.status <> 'undone'
      -- A photo or paper goes where its record goes, and stays kept after that record is taken off.
      and not exists (select 1 from horsegpt.care_records c where c.animal_id = u.animal_id and (u.file_path = any (c.file_paths) or u.file_path = c.details ->> 'filePath')
                         and horsegpt.health_kept(c.animal_id, c.area_code, c.kind, c.only_me))
      and not exists (select 1 from horsegpt.care_record_history h where h.animal_id = u.animal_id and h.action = 'removed' and h.put_back_at is null
                         and (h.before -> 'file_paths' ? u.file_path or u.file_path = h.before -> 'details' ->> 'filePath')
                         and horsegpt.health_kept(h.animal_id, h.area_code, h.before ->> 'kind', (h.before ->> 'only_me')::boolean))
    order by u.created_at desc limit 200);
$$;

-- A yes for a number of days opens the records to look at, never to change, and ends by itself. The rest of the share stays as it was.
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
               and (v_sens <> 'health' or p_area = any (s.health_areas)
                    or (s.can_see_health and (s.health_until is null or (s.health_until > now() and not p_write))))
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

-- Who a horse is shared with: health access whose days are up no longer counts.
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
           s.can_see_health and (s.health_until is null or s.health_until > now()), s.can_see_money, s.can_edit, s.health_areas, true, s.created_at, s.expires_at, null::text
    from horsegpt.horse_shares s left join horsegpt.accounts a on a.user_id = s.user_id
    where s.animal_id = p_animal and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())
    union all
    select 'link', i.id::text, coalesce(i.label, 'Share link'), i.role, i.can_see_health, i.can_see_money, i.can_edit,
           i.health_areas, i.invitee_email_hash is not null, i.created_at, i.expires_at, i.code
    from horsegpt.care_invites i
    where i.animal_id = p_animal and i.used_at is null and i.revoked_at is null and i.expires_at > now()
    order by 10 desc;
end $function$;

revoke all on function horsegpt.health_good_coggins(uuid) from public, anon, authenticated;
grant execute on function horsegpt.health_good_coggins(uuid) to service_role;
revoke all on function horsegpt.health_group(text, text), horsegpt.health_closed(uuid, text), horsegpt.health_kept(uuid, text, text, boolean), horsegpt.health_history_shown(uuid, uuid, text, jsonb), horsegpt.health_open_records(uuid), horsegpt.health_papers_badge(uuid), horsegpt.health_report_to_share(uuid, date, date) from public, anon, authenticated;
grant execute on function horsegpt.health_group(text, text), horsegpt.health_closed(uuid, text), horsegpt.health_kept(uuid, text, text, boolean), horsegpt.health_history_shown(uuid, uuid, text, jsonb), horsegpt.health_open_records(uuid), horsegpt.health_papers_badge(uuid), horsegpt.health_report_to_share(uuid, date, date) to authenticated, service_role;
