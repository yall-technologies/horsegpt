-- Several facts saved, or several classes' draws read, in one call. Each one still goes through the function that did it
-- before (svc_fact_record, svc_fact_record_db, event_draw_list), with that function's own checks. Nothing old is changed or removed.
-- Undo: web/supabase/undo/UNDO_20261226169992_horsegpt_facts_and_draws_together.sql

-- Server only. One refused fact doesn't stop the others. Two calls at once take turns, so they can't block each other.
create or replace function horsegpt.svc_facts_record(p_facts jsonb, p_own_data boolean default false)
returns table (ord integer, fact_id uuid, outcome text, problem text)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
declare f jsonb; v_ord integer; v_id uuid; v_out text;
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('svc_facts_record'));
  for f, v_ord in select x.value, x.ordinality::integer from jsonb_array_elements(p_facts) with ordinality x order by x.ordinality loop
    begin
      if p_own_data then
        select r.fact_id, r.outcome into v_id, v_out
          from horsegpt.svc_fact_record_db(f ->> 'subject_kind', f ->> 'subject_ref', f ->> 'field', f ->> 'value', f ->> 'unit',
            (f ->> 'as_of')::date, f ->> 'source_url', f ->> 'quote', (f ->> 'trust_level')::smallint, f ->> 'refresh_class', f ->> 'app_path', null) r;
      else
        select r.fact_id, r.outcome into v_id, v_out
          from horsegpt.svc_fact_record(f ->> 'subject_kind', f ->> 'subject_ref', f ->> 'field', f ->> 'value', f ->> 'unit',
            (f ->> 'as_of')::date, (f ->> 'source_id')::uuid, f ->> 'quote', null, (f ->> 'trust_level')::smallint, f ->> 'refresh_class', 'research', null) r;
      end if;
      return query select v_ord, v_id, v_out, null::text;
    exception when others then
      return query select v_ord, null::uuid, null::text, sqlerrm;
    end;
  end loop;
end $$;
revoke all on function horsegpt.svc_facts_record(jsonb, boolean) from public, anon, authenticated;
grant execute on function horsegpt.svc_facts_record(jsonb, boolean) to service_role;

-- Only places and times: no rider or horse names. A class with no draw to show is left out.
create or replace function horsegpt.event_draw_times(p_classes uuid[])
returns table (class_id uuid, draw_position integer, ride_at timestamptz)
language plpgsql stable security invoker set search_path = '' as $$
#variable_conflict use_column
declare v_class uuid;
begin
  foreach v_class in array coalesce(p_classes, '{}') loop
    begin
      return query select v_class, d.draw_position, d.ride_at from horsegpt.event_draw_list(v_class) d;
    exception when invalid_parameter_value then null; -- HG_NOT_DRAWN
    end;
  end loop;
end $$;
revoke all on function horsegpt.event_draw_times(uuid[]) from public, anon;
grant execute on function horsegpt.event_draw_times(uuid[]) to authenticated, service_role;
