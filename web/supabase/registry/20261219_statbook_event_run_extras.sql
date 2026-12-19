-- StatBook (Results): show the new SaddleBook / NBHA details members asked for (Dec 19, 17:10):
-- producer, producer website, place, registered, division, go-round and pedigree.
-- Reads the add-only tables barrel_db.event_details, barrel_db.run_extras, barrel_db.horse_pedigree_links.
-- Adds three NEW key-gated, read-only lookups. Changes NO existing row, table or function.
--   horsegpt_event_more(key, src, ref)          -> jsonb { details: producer, website, venue, city, state, dates, fees;
--                                                         runs: [class, place, horse, rider, time, registered, division, go-round] }
--   horsegpt_results_more(key, kind, ref, n)    -> one row per run of a horse or rider that has extras or a producer
--   horsegpt_results_horse_more(key, ref)       -> jsonb { pedigree link: sire, dam, dam sire, breed, foal year;
--                                                         from results: registration no., owner, breeder, dam, dam sire }
-- Undo: UNDO_20261219_statbook_event_run_extras.sql

create function public.horsegpt_event_more(p_key text, p_src text, p_ref text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_d jsonb; v_r jsonb;
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_src <> 'barrel' or p_ref is null or length(p_ref) > 120 then return null; end if;
  select to_jsonb(x) into v_d from (
    select d.event_name name, d.producer, d.producer_website, d.venue, d.city, d.state, d.dates_text, d.start_date, d.end_date,
           d.entry_fee, d.added_money, d.source_url, d.source
    from barrel_db.event_details d where d.source_event_id = p_ref) x;
  select jsonb_agg(to_jsonb(y)) into v_r from (
    select r.class_name, r.place, r.horse_key, r.rider_key, r.time_sec, x.registered, x.division, x.go_round
    from barrel_db.results r join barrel_db.run_extras x on x.source_result_id = r.source_result_id
    where r.source_event_id = p_ref and r.dup_reason is null limit 2000) y;
  if v_d is null and v_r is null then return null; end if;
  return jsonb_build_object('details', v_d, 'runs', coalesce(v_r, '[]'::jsonb));
end $$;

create function public.horsegpt_results_more(p_key text, p_kind text, p_ref text, p_limit int default 300)
returns table(event_ref text, class_name text, place text, horse_ref text, rider_ref text, time_sec numeric,
              registered boolean, division text, go_round text, producer text, producer_website text)
language plpgsql stable security definer set search_path to '' as $$
declare n int := least(greatest(coalesce(p_limit, 300), 1), 500);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_kind not in ('horse', 'rider') or p_ref is null or length(p_ref) > 120 then return; end if;
  return query
  select r.source_event_id, r.class_name, r.place, r.horse_key, r.rider_key, r.time_sec,
         x.registered, x.division, x.go_round, d.producer, d.producer_website
  from barrel_db.results r
  left join barrel_db.run_extras x on x.source_result_id = r.source_result_id
  left join barrel_db.event_details d on d.source_event_id = r.source_event_id
  where ((p_kind = 'horse' and r.horse_key = p_ref) or (p_kind = 'rider' and r.rider_key = p_ref))
    and r.dup_reason is null and (x.source_result_id is not null or d.source_event_id is not null)
  order by horsegpt_read.d(r.event_date) desc nulls last limit n;
end $$;

create function public.horsegpt_results_horse_more(p_key text, p_ref text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_p jsonb; v_r jsonb;
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_ref is null or length(p_ref) > 120 then return null; end if;
  select to_jsonb(x) into v_p from (
    select l.sire_name sire, l.dam_name dam, l.dam_sire_name dam_sire, l.breed, l.foal_year, l.match_method
    from barrel_db.horse_pedigree_links l where l.horse_key = p_ref) x;
  select to_jsonb(y) into v_r from (
    select max(r.horse_reg_no) reg_no, max(r.owner) owner, max(r.breeder) breeder, max(r.sire) sire, max(r.dam) dam,
           max(r.dam_sire) dam_sire
    from barrel_db.results r where r.horse_key = p_ref) y;
  return jsonb_build_object('pedigree', v_p, 'records', v_r);
end $$;

revoke all on function public.horsegpt_event_more(text, text, text), public.horsegpt_results_more(text, text, text, int),
  public.horsegpt_results_horse_more(text, text) from public, anon, authenticated;
grant execute on function public.horsegpt_event_more(text, text, text), public.horsegpt_results_more(text, text, text, int),
  public.horsegpt_results_horse_more(text, text) to anon;
