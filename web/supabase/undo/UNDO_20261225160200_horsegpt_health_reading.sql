-- Undo of 20261225160200_horsegpt_health_reading.sql. Records an owner kept to themselves show again to everybody the horse is shared with.
drop policy if exists care_record_history_owner_choice on horsegpt.care_record_history;
drop policy if exists feed_plans_owner_choice on horsegpt.feed_plans;
drop policy if exists medication_plans_owner_choice on horsegpt.medication_plans;
drop policy if exists care_records_owner_choice on horsegpt.care_records;
create or replace function horsegpt.can_see_record_file(p_name text)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from horsegpt.uploads u where u.file_path = p_name and horsegpt.can_see_upload(u.id));
$$;
drop function if exists horsegpt.health_report_to_share(uuid, date, date);
drop function if exists horsegpt.health_papers_badge(uuid);
drop function if exists horsegpt.health_open_records(uuid);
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

