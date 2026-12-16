-- Event pages: more details from every source we hold (Kinnon's Vercel comment on /results/event/barrel/bbr-67898, Dec 16).
-- One new key-gated, read-only lookup. Changes NO existing row, table or function.
--   horsegpt_event_extra(key, src, ref) -> jsonb {
--     details: the event row from raw.events (SGP, NextGen, SaddleBook, Stockyard, BarrelEntryPro): name, venue, address,
--              arena, producer, association, entries, added money, entry fee, paid out, classes, results page;
--     horses:  per horse in this event's results, what the results rows hold: registration no., sire, dam, dam's sire,
--              owner, breeder;
--     riders:  per rider: hometown, member number;
--     points:  per rider + time: points earned (BBR; added Dec 16 for "N pts" on the event page) }
-- Undo: drop function if exists public.horsegpt_event_extra(text, text, text);

create or replace function public.horsegpt_event_extra(p_key text, p_src text, p_ref text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_plat text; v_id text; v_d jsonb; v_h jsonb; v_r jsonb; v_p jsonb;
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_src <> 'barrel' or p_ref is null or length(p_ref) > 120 then return null; end if;
  select b.platform into v_plat from horsegpt_read.barrel_events b where b.event_ref = p_ref limit 1;
  v_id := p_ref;
  select to_jsonb(x) into v_d from (
    select e.name, e.venue, e.venue_address, e.arena, coalesce(e.producer_name, null) producer, e.association,
           e.start_date, e.end_date, e.city, e.state, e.total_entries, e.added_money, e.entry_fee_raw entry_fee,
           e.total_paid_out, e.num_classes, coalesce(e.results_source_url, e.source_url) source_url, e.platform
    from raw.events e where e.platform = v_plat and e.event_id = v_id
    order by e.scraped_at desc nulls last limit 1) x;
  select jsonb_agg(to_jsonb(y)) into v_h from (
    select r.horse_key, max(r.horse_reg_no) reg_no, max(r.sire) sire, max(r.dam) dam, max(r.dam_sire) dam_sire,
           max(r.owner) owner, max(r.breeder) breeder
    from barrel_db.results r where r.source_event_id = p_ref and r.horse_key is not null
      and coalesce(r.horse_reg_no, r.sire, r.dam, r.dam_sire, r.owner, r.breeder) is not null
    group by r.horse_key limit 2000) y;
  select jsonb_agg(to_jsonb(z)) into v_r from (
    select r.rider_key, max(r.rider_hometown) hometown, max(r.rider_member_id) member_no
    from barrel_db.results r where r.source_event_id = p_ref and r.rider_key is not null
      and coalesce(r.rider_hometown, r.rider_member_id) is not null
    group by r.rider_key limit 2000) z;
  select jsonb_agg(to_jsonb(w)) into v_p from (
    select r.rider_key, r.time_sec, max(r.points) points
    from barrel_db.results r where r.source_event_id = p_ref and r.rider_key is not null and r.points is not null
    group by r.rider_key, r.time_sec limit 5000) w;
  return jsonb_build_object('platform', v_plat, 'details', v_d, 'horses', coalesce(v_h, '[]'::jsonb), 'riders', coalesce(v_r, '[]'::jsonb),
                            'points', coalesce(v_p, '[]'::jsonb));
end $$;

revoke all on function public.horsegpt_event_extra(text, text, text) from public, anon, authenticated;
grant execute on function public.horsegpt_event_extra(text, text, text) to anon;
