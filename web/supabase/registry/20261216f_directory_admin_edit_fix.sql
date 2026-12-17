-- yalls-backend fix (Dec 16 2026): admin edit keeps service/discipline tags spelled as the directory stores them
-- (e.g. 'Veterinary', not 'veterinary'). Undo: re-run section 6c of 20261216e_directory_map_admin.sql.
create or replace function public.horsegpt_business_admin_edit(p_key text, p_actor text, p_listing text, p_changes jsonb, p_reason text)
returns jsonb language plpgsql volatile security definer set search_path to '' as $function$
declare
  v_before jsonb; v_after jsonb; k text;
  v_allowed text[] := array['name','type_label','page_kind','city','state','website','phones','emails','address','hours',
                            'description','services','disciplines','listing_group','closed','lat','lng'];
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'say why (3+ letters)' using errcode = '22023'; end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' or p_changes = '{}'::jsonb then raise exception 'nothing to change' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p_changes) loop
    if not k = any(v_allowed) then raise exception 'field % can''t be changed here', k using errcode = '22023'; end if;
  end loop;
  if p_changes ? 'name' and char_length(btrim(coalesce(p_changes->>'name', ''))) < 2 then raise exception 'name too short' using errcode = '22023'; end if;
  if p_changes ? 'state' and coalesce(p_changes->>'state', '') !~ '^([A-Z]{2})?$' then raise exception 'state must be 2 capital letters' using errcode = '22023'; end if;
  if p_changes ? 'listing_group' and p_changes->>'listing_group' not in ('equine', 'non_equine') then raise exception 'group must be equine or non_equine' using errcode = '22023'; end if;
  if (p_changes ? 'lat') <> (p_changes ? 'lng') then raise exception 'send lat and lng together' using errcode = '22023'; end if;
  if p_changes ? 'lat' and p_changes->>'lat' is not null
     and ((p_changes->>'lat')::double precision not between -90 and 90 or (p_changes->>'lng')::double precision not between -180 and 180)
  then raise exception 'map point out of range' using errcode = '22023'; end if;

  select to_jsonb(b) into v_before from horsegpt_read.businesses b where b.listing_id = p_listing for update;
  if v_before is null then raise exception 'no such listing' using errcode = 'P0002'; end if;

  update horsegpt_read.businesses b set
    name          = case when p_changes ? 'name' then left(btrim(p_changes->>'name'), 200) else b.name end,
    type_label    = case when p_changes ? 'type_label' then nullif(left(btrim(p_changes->>'type_label'), 80), '') else b.type_label end,
    page_kind     = case when p_changes ? 'page_kind' then nullif(left(btrim(p_changes->>'page_kind'), 40), '') else b.page_kind end,
    city          = case when p_changes ? 'city' then nullif(left(btrim(p_changes->>'city'), 80), '') else b.city end,
    state         = case when p_changes ? 'state' then nullif(p_changes->>'state', '') else b.state end,
    website       = case when p_changes ? 'website' then horsegpt_read.clean_url(nullif(btrim(p_changes->>'website'), '')) else b.website end,
    phones        = case when p_changes ? 'phones' then (select coalesce(array_agg(x) filter (where x <> ''), '{}') from
                      (select regexp_replace(e, '\D', '', 'g') x from jsonb_array_elements_text(p_changes->'phones') e limit 5) s) else b.phones end,
    emails        = case when p_changes ? 'emails' then (select coalesce(array_agg(lower(btrim(e))) filter (where btrim(e) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'), '{}')
                      from (select e from jsonb_array_elements_text(p_changes->'emails') e limit 5) s) else b.emails end,
    address       = case when p_changes ? 'address' then nullif(left(btrim(p_changes->>'address'), 300), '') else b.address end,
    hours         = case when p_changes ? 'hours' then nullif(left(btrim(p_changes->>'hours'), 500), '') else b.hours end,
    description   = case when p_changes ? 'description' then nullif(left(btrim(p_changes->>'description'), 2000), '') else b.description end,
    services      = case when p_changes ? 'services' then (select coalesce(array_agg(distinct btrim(e)) filter (where btrim(e) <> ''), '{}')
                      from (select e from jsonb_array_elements_text(p_changes->'services') e limit 20) s) else b.services end,
    disciplines   = case when p_changes ? 'disciplines' then (select coalesce(array_agg(distinct btrim(e)) filter (where btrim(e) <> ''), '{}')
                      from (select e from jsonb_array_elements_text(p_changes->'disciplines') e limit 20) s) else b.disciplines end,
    listing_group = case when p_changes ? 'listing_group' then p_changes->>'listing_group' else b.listing_group end,
    closed        = case when p_changes ? 'closed' then coalesce((p_changes->>'closed')::boolean, false) else b.closed end,
    lat           = case when p_changes ? 'lat' then (p_changes->>'lat')::double precision else b.lat end,
    lng           = case when p_changes ? 'lng' then (p_changes->>'lng')::double precision else b.lng end,
    geo_precision = case when p_changes ? 'lat' then case when p_changes->>'lat' is null then null else 'admin' end else b.geo_precision end,
    geo_source    = case when p_changes ? 'lat' then case when p_changes->>'lat' is null then null else 'admin pin by ' || left(p_actor, 40) end else b.geo_source end
  where b.listing_id = p_listing;

  select to_jsonb(b) into v_after from horsegpt_read.businesses b where b.listing_id = p_listing;
  insert into horsegpt_read.listing_admin_log (actor, action, listing_id, before, after, reason)
  values (left(p_actor, 80), case when p_changes ? 'lat' and (select count(*) from jsonb_object_keys(p_changes)) = 2 then 'move_pin' else 'edit' end,
          p_listing,
          (select jsonb_object_agg(k2, v_before->k2) from jsonb_object_keys(p_changes) k2),
          (select jsonb_object_agg(k2, v_after->k2) from jsonb_object_keys(p_changes) k2),
          left(btrim(p_reason), 500));
  return v_after - 'built_at';
end $function$;

notify pgrst, 'reload schema';
