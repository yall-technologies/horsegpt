-- Coming events the results database already holds, for the event finder (results database, yalls-backend).
-- One new key-gated, read-only lookup. Changes no saved row and no other function.
--   horsegpt_events_ahead(key, source, limit): events that have not ended, soonest first, with the listing's own facts.
-- Runs only on the owner's yes by name. The app doesn't call it until the switch events_outside_pull is on.
create or replace function public.horsegpt_events_ahead(p_key text, p_source text, p_limit integer default 1000)
returns table (ref text, name text, kind text, start_date date, end_date date, venue text, address text, city text, state text, producer text, source_url text, details jsonb)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_source is distinct from 'wpra' then return; end if;
  return query
    select w.wpra_id, w.name, w.kind, w.start_date, w.end_date, w.venue, w.address, w.city, w.state, w.producer, w.source_url, coalesce(w.details, '[]'::jsonb)
      from raw.wpra_events w
     where coalesce(w.end_date, w.start_date) >= current_date and w.wpra_id is not null and w.name is not null
     order by w.start_date, w.wpra_id limit greatest(1, least(p_limit, 5000));
end $$;
revoke all on function public.horsegpt_events_ahead(text, text, integer) from public, anon, authenticated;
grant execute on function public.horsegpt_events_ahead(text, text, integer) to anon;
