-- Undo of 20261226169912_horsegpt_positive_coggins_decides.sql: the last Coggins saved decides again, at check-in and for readiness, and nobody is told when two disagree.
drop trigger if exists care_records_coggins_disagree on horsegpt.care_records;
drop function if exists horsegpt.coggins_disagree();
create or replace function horsegpt.coggins_standing(p_horse uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id
    from (select r.id, r.occurred_on, r.details ->> 'result' as said,
                 least(coalesce(r.expires_on, r.next_due_on, (r.occurred_on + interval '12 months')::date),
                       (r.occurred_on + make_interval(months => horsegpt.setting_int('daysheet_coggins_months', 12)))::date) as until
            from horsegpt.care_records r
           where r.animal_id = p_horse and r.kind = 'coggins'
           order by r.occurred_on desc, r.created_at desc
           limit 1) c
   where horsegpt.coggins_plain_negative(c.said) and c.until >= current_date
     and c.occurred_on <= current_date + 1; -- a day ahead is still today in some time zones
$$;
CREATE OR REPLACE FUNCTION "horsegpt"."gate_coggins"("p_event" "uuid") RETURNS TABLE("entry_id" "uuid", "tested_on" "date", "expires_on" "date", "result" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select en.id,
         c.occurred_on,
         coalesce(c.expires_on, c.next_due_on, (c.occurred_on + interval '12 months')::date),
         nullif(left(coalesce(c.details->>'result', ''), 20), '')
  from horsegpt.entries en
  cross join lateral (
    select r.occurred_on, r.expires_on, r.next_due_on, r.details
    from horsegpt.care_records r
    where r.animal_id = en.animal_id and r.kind = 'coggins'
    order by r.occurred_on desc, r.created_at desc
    limit 1
  ) c
  where en.event_id = p_event and en.animal_id is not null
    and en.status not in ('scratched', 'cancelled')
    and horsegpt.can_staff_event(p_event)
$$;
drop function if exists horsegpt.coggins_may_be_positive(text);
