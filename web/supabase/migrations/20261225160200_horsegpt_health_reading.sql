-- Who sees a health record: an owner can keep a whole group or one record to themselves, or open a group to members or everybody.
-- Nothing changes until an owner picks something. Undo: supabase/undo/UNDO_20261225160200_horsegpt_health_reading.sql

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

-- Added on top of the rules already there: they can only hide more, never show more. Whoever wrote a record always sees it.
create policy care_records_owner_choice on horsegpt.care_records as restrictive for select to authenticated
  using (created_by = (select auth.uid()) or animal_id is null
         or ((not only_me or horsegpt.horse_owner_or_parent(animal_id)) and not horsegpt.health_closed(animal_id, horsegpt.health_group(area_code, kind))));
create policy medication_plans_owner_choice on horsegpt.medication_plans as restrictive for select to authenticated
  using (created_by = (select auth.uid()) or not horsegpt.health_closed(animal_id, 'regimens'));
create policy feed_plans_owner_choice on horsegpt.feed_plans as restrictive for select to authenticated
  using (created_by = (select auth.uid()) or not horsegpt.health_closed(animal_id, 'feed'));
create policy care_record_history_owner_choice on horsegpt.care_record_history as restrictive for select to authenticated
  using (written_by = (select auth.uid()) or animal_id is null
         or ((coalesce((before ->> 'only_me')::boolean, false) is false or horsegpt.horse_owner_or_parent(animal_id))
             and not horsegpt.health_closed(animal_id, horsegpt.health_group(area_code, before ->> 'kind'))));

-- What an owner opened to members or everybody: what, when and the result. Never notes, names, cost or files, and never a record marked "only me".
create function horsegpt.health_open_records(p_animal uuid)
returns table (id uuid, group_key text, kind text, kind_name text, title text, occurred_on date, next_due_on date, expires_on date, result text)
language sql stable security definer set search_path = '' as $$
  with g as (
    select k.key from (values ('medical'), ('regimens'), ('feed'), ('papers')) k (key)
     where horsegpt.flag_on('health_open_groups') and horsegpt.horse_field_audience(p_animal, k.key) in ('members', 'public') and horsegpt.horse_field_allowed(p_animal, k.key))
  select r.id, g.key, r.kind, k.name, r.title, r.occurred_on, r.next_due_on, r.expires_on, nullif(left(coalesce(r.details ->> 'result', ''), 80), '')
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

-- "Papers current": yes only for a Coggins test that didn't come back positive and hasn't run out. One still at the lab doesn't count. It never says a horse's papers are out of date.
create function horsegpt.health_papers_badge(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.horse_field_allowed(p_animal, 'papers_badge') and coalesce((
    select coalesce(r.details ->> 'result', '') !~* 'pos'
       and coalesce(r.expires_on, r.next_due_on, (r.occurred_on + make_interval(months => horsegpt.setting_int('daysheet_coggins_months', 12)))::date) >= current_date
      from horsegpt.care_records r where r.animal_id = p_animal and r.kind = 'coggins'
       and coalesce(r.details ->> 'result', '') !~* 'wait|pending|suspect|inconclusive'
     order by r.occurred_on desc, r.created_at desc limit 1), false);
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
    where c.area_code in ('health', 'vaccines', 'farrier', 'dental', 'breeding') and not c.only_me
    order by c.occurred_on desc nulls last limit 200)
  union all
  (select 'file'::text, u.id, coalesce(u.kind_detected, u.kind_hint), coalesce(u.title, u.file_name, 'File'), u.created_at::date
     from horsegpt.uploads u join l on l.animal_id = u.animal_id
    where u.status <> 'undone'
    order by u.created_at desc limit 200);
$$;

revoke all on function horsegpt.health_group(text, text), horsegpt.health_closed(uuid, text), horsegpt.health_open_records(uuid), horsegpt.health_papers_badge(uuid), horsegpt.health_report_to_share(uuid, date, date) from public, anon, authenticated;
grant execute on function horsegpt.health_group(text, text), horsegpt.health_closed(uuid, text), horsegpt.health_open_records(uuid), horsegpt.health_papers_badge(uuid), horsegpt.health_report_to_share(uuid, date, date) to authenticated, service_role;
