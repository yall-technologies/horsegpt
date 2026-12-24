-- Says which outside source each event came from, for the source off switch (SAAS-192). Reads only.
-- Undo: UNDO_20261224_event_sources.sql
create or replace function public.horsegpt_event_sources(p_key text, p_src text, p_refs text[])
returns table(ref text, label text, url text) language plpgsql stable security definer set search_path to '' as $function$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if coalesce(cardinality(p_refs), 0) = 0 or cardinality(p_refs) > 200 then return; end if;
  if p_src = 'equine' then
    return query select e.id::text, s.name, coalesce(e.source_url, s.url) from equine_db.events e left join equine_db.sources s on s.id = e.source_id
     where e.id = any (select x::bigint from unnest(p_refs) x where x ~ '^\d{1,18}$');
  elsif p_src = 'barrel' then
    return query select x.r, coalesce(b.platform, v.platform), coalesce(b.source_url, v.source_url) from unnest(p_refs) x(r)
      left join horsegpt_read.barrel_events b on b.event_ref = x.r left join horsegpt_read.ent_event v on v.event_ref = x.r
     where b.event_ref is not null or v.event_ref is not null;
  elsif p_src = 'prca' then
    return query select x.r, 'prca'::text, null::text from unnest(p_refs) x(r);
  end if;
end $function$;
revoke all on function public.horsegpt_event_sources(text, text, text[]) from public;
grant execute on function public.horsegpt_event_sources(text, text, text[]) to anon, service_role;
