-- UNDO for 20261216h_directory_types_v2.sql: puts types, disciplines and services back to how 20261216g left them.
set statement_timeout = '25min';
update horsegpt_read.businesses b
   set main_type = k.main_type, type_tags = k.type_tags, type_basis = k.type_basis, disciplines = k.disciplines, services = k.services
  from horsegpt_read.businesses_bak_20261216h k where k.listing_id = b.listing_id;
update horsegpt_read.listing_type l
   set main_type = k.main_type, type_tags = k.type_tags, type_basis = k.type_basis, type_score = k.type_score, typed_at = k.typed_at
  from horsegpt_read.listing_type_bak_20261216h k where k.listing_id = l.listing_id;
drop table if exists horsegpt_read.listing_site;
-- map function back to the 20261216g version (no discipline filter)
drop function public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text, text);
create function public.horsegpt_business_map(p_key text, p_south double precision, p_west double precision,
  p_north double precision, p_east double precision, p_q text default null, p_state text default null,
  p_kind text default null, p_group text default null, p_service text default null, p_open_only boolean default false,
  p_limit integer default 1500, p_type text default null)
returns table (listing_id text, slug text, name text, page_kind text, city text, state text, lat double precision,
               lng double precision, geo_precision text, google_rating numeric, closed boolean, main_type text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(lower(replace(replace(btrim(coalesce(p_q, '')), '%', ''), '_', '')), '');
  v_type text := nullif(btrim(coalesce(p_type, '')), '');
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.page_kind, b.city, b.state, b.lat, b.lng, b.geo_precision, b.google_rating, b.closed,
           b.main_type, count(*) over ()
    from horsegpt_read.businesses b
    where not b.hidden and b.lat is not null
      and b.lat between least(p_south, p_north) and greatest(p_south, p_north)
      and (case when p_west <= p_east then b.lng between p_west and p_east else (b.lng >= p_west or b.lng <= p_east) end)
      and (v_q is null or lower(b.name) like '%' || v_q || '%' or lower(coalesce(b.city, '')) = v_q)
      and (p_state is null or b.state = upper(p_state))
      and (p_kind is null or b.page_kind = p_kind)
      and (p_group is null or b.listing_group = p_group)
      and (p_service is null or b.services @> array[p_service])
      and (v_type is null or b.main_type = v_type or b.type_tags @> array[v_type])
      and (not coalesce(p_open_only, false) or not b.closed)
    order by (v_type is not null and b.main_type = v_type) desc, (b.listing_group = 'equine') desc,
             (b.geo_precision = 'street') desc, coalesce(b.google_reviews, 0) desc, b.listing_id
    limit least(greatest(coalesce(p_limit, 1500), 1), 2500);
end $$;
revoke all on function public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text) from public, anon, authenticated;
grant execute on function public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text) to anon, service_role;
notify pgrst, 'reload schema';
-- backups stay until Kinnon says they can go
