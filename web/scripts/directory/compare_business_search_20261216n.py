
KEY = "  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;\n"
old = open("search_def.sql").read()
assert KEY in old
old = old.replace(KEY, "").replace("public.horsegpt_business_search", "pg_temp.s_old").strip()
mig = open("biz_speed.sql").read()
i = mig.index("CREATE OR REPLACE FUNCTION public.horsegpt_business_search")
new = mig[i:].replace(KEY, "").replace("public.horsegpt_business_search", "pg_temp.s_new").strip()
assert "horsegpt_read.ok" not in new and "horsegpt_read.ok" not in old
combos = [
    "",
    "p_offset=>25",
    "p_offset=>4975",
    "p_q=>'vet'",
    "p_q=>'Vet', p_group=>'equine', p_open_only=>true, p_limit=>12",
    "p_q=>'stephenville'",
    "p_q=>'ranch', p_state=>'TX'",
    "p_state=>'TX'",
    "p_state=>'OK', p_offset=>50",
    "p_kind=>'trainer'",
    "p_type=>'trainer'",
    "p_type=>'farrier', p_state=>'CA'",
    "p_discipline=>'barrel racing'",
    "p_breed=>'Quarter Horse'",
    "p_group=>'non_equine'",
    "p_group=>'equine', p_open_only=>true, p_limit=>12",
    "p_service=>'boarding'",
    "p_sort=>'rating'",
    "p_sort=>'rating', p_state=>'TX'",
    "p_open_only=>true",
    "p_lat=>32.22, p_lng=>-98.2, p_radius_km=>160",
    "p_lat=>32.22, p_lng=>-98.2, p_radius_km=>160, p_type=>'vet', p_group=>'equine', p_open_only=>true, p_limit=>12",
    "p_lat=>39.7, p_lng=>-104.9, p_radius_km=>800, p_sort=>'rating'",
    "p_q=>'zzzznotathing'",
    "p_q=>'a'",
    "p_q=>'%_'",
    "p_type=>'boarding', p_offset=>100",
    "p_q=>'quarter', p_sort=>'rating', p_offset=>25",
]
out = [
    "\\set ON_ERROR_STOP on",
    "begin;",
    old + ";",
    "\\i biz_speed.sql",
    new + ";",
    "create temp table cmp(i int, args text, same_ids boolean, same_sortkeys boolean, n_old int, total_old bigint, total_new bigint, ms_old numeric, ms_new numeric);",
]
for k, c in enumerate(combos):
    c2 = c.replace("'", "''")
    a = "p_key=>null" + (", " + c if c else "")
    out.append(f"""do $$ declare t0 timestamptz; t1 timestamptz; t2 timestamptz; o jsonb; n jsonb; oi text[]; ni text[]; ot bigint; nt bigint; begin
  t0 := clock_timestamp(); select jsonb_agg(jsonb_build_array(x.closed, x.listing_group, x.name, case when '{c2}' like '%rating%' then x.google_rating end, case when '{c2}' like '%rating%' then x.google_reviews end, x.distance_km, x.main_type)), array_agg(x.listing_id), max(x.total) into o, oi, ot from pg_temp.s_old({a}) x;
  t1 := clock_timestamp(); select jsonb_agg(jsonb_build_array(x.closed, x.listing_group, x.name, case when '{c2}' like '%rating%' then x.google_rating end, case when '{c2}' like '%rating%' then x.google_reviews end, x.distance_km, x.main_type)), array_agg(x.listing_id), max(x.total) into n, ni, nt from pg_temp.s_new({a}) x;
  t2 := clock_timestamp();
  insert into cmp values ({k}, '{c2}', oi is not distinct from ni, o is not distinct from n, coalesce(cardinality(oi),0), ot, nt,
    round(extract(epoch from t1-t0)*1000,1), round(extract(epoch from t2-t1)*1000,1)); end $$;""")
out.append("select * from cmp order by i;")
out.append(
    "select 'facets_live_vs_cache' as chk, count(*) as diffs from ((select facet, value, n from horsegpt_read.business_facet_counts except all select * from pg_temp.f_live(null)) union all (select * from pg_temp.f_live(null) except all select facet, value, n from horsegpt_read.business_facet_counts)) d;"
)
out.append(
    "explain (analyze) select count(*) from horsegpt_read.businesses b where not b.hidden and (lower(b.name) like '%vet%' or lower(coalesce(b.city,''))='vet') and b.listing_group='equine' and not b.closed;"
)
out.append("rollback;")
# live facets = old function body without key check, defined before migration
f = open("facets_def.sql").read().replace(KEY, "").replace("public.horsegpt_business_facets", "pg_temp.f_live").strip()
out.insert(3, f + ";")
open("test_biz.sql", "w").write("\n".join(out) + "\n")
print("ok", len(combos))
