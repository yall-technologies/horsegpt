-- Lets the Imports screen in Admin read when each source last loaded and when it was due again.
-- Adds one read-only function over pipeline.source_health, the view made for that screen on Dec 19. Changes no saved record.
-- Undo: UNDO_20261225_import_health.sql
begin;
create or replace function public.horsegpt_import_health(p_key text)
returns table (slug text, name text, enabled boolean, has_loader boolean, last_status text, last_finished_at timestamptz,
  next_pull_at timestamptz, open_alerts text)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select h.slug, h.name, h.enabled, h.client_module is not null, h.last_status, h.last_finished_at, h.next_pull_at, h.open_alerts
  from pipeline.source_health h order by h.last_finished_at desc nulls last, h.name;
end $f$;
revoke all on function public.horsegpt_import_health(text) from public;
grant execute on function public.horsegpt_import_health(text) to anon, authenticated, service_role;
commit;
