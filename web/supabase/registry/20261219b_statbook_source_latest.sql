-- StatBook freshness (W44): the latest event date and the number of events each results source holds, for the app's
-- timed job. One new key-gated, read-only lookup over the small summary tables. Changes NO existing row, table or function.
--   horsegpt_source_latest(key) -> rows (src: barrel | wpra | prca | equine, latest date, events)
-- Undo: UNDO_20261219b_statbook_source_latest.sql

create function public.horsegpt_source_latest(p_key text)
returns table(src text, latest date, events bigint) language plpgsql stable security definer set search_path to '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select 'barrel'::text, max(b.start_date) filter (where b.start_date <= current_date), count(*) from horsegpt_read.barrel_events b where coalesce(b.platform, '') <> 'WPRA'
  union all select 'wpra', max(b.start_date) filter (where b.start_date <= current_date), count(*) from horsegpt_read.barrel_events b where b.platform = 'WPRA'
  union all select 'prca', max(r.start_date) filter (where r.start_date <= current_date), count(*) from prca_db.rodeos r
  union all select 'equine', max(e.start_date) filter (where e.start_date <= current_date), count(*) from equine_db.events e;
end $$;

revoke all on function public.horsegpt_source_latest(text) from public, anon, authenticated;
grant execute on function public.horsegpt_source_latest(text) to anon;
