-- Wave 3: score classes place themselves (judged events: reining, cutting, cow horse, pleasure, ...).
-- Before: class_finalize placed by time only, so a class with scores and no times got no places or money.
-- After: a class with no times but with scores places by score (highest first, ties share), in one division '1D'.
-- Timed classes are unchanged (same body as the live definition, md5 08c1ee9753e0c680dbeeefc21216d308 checked 2026-12-16T04:10Z).
-- UNDO: re-run the class_finalize definition from 20261216120000_horsegpt_horses_results.sql (lines 2670-2717).

create or replace function horsegpt.class_finalize(p_class uuid, p_official boolean default true)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_fast numeric; v_n int; v_scored int;
begin
  select * into c from horsegpt.classes where id = p_class for update;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  select min(r.time_seconds) into v_fast from horsegpt.results r
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.time_seconds is not null and r.no_time_code is null;
  update horsegpt.results r set division = null, place = null, tie_count = 1
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and (r.time_seconds is null or r.no_time_code is not null);
  -- Judged classes (reining, cutting, cow horse, pleasure, ...): no times, only scores. One division, highest score wins,
  -- equal scores tie and share the money for the places they cover.
  select count(*) into v_scored from horsegpt.results r
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.score is not null and r.no_time_code is null;
  if v_fast is null and v_scored > 0 then
    update horsegpt.results r set division = '1D'
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.score is not null and r.no_time_code is null;
    with ranked as (
      select r.id, rank() over (order by r.score desc) pl, count(*) over (partition by r.score) tc
      from horsegpt.results r
      where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.division = '1D')
    update horsegpt.results r set place = ranked.pl, tie_count = ranked.tc from ranked where ranked.id = r.id;
    insert into horsegpt.class_divisions (class_id, division, sort, cutoff_seconds, entries_count)
    values (p_class, '1D', 1, null, v_scored)
    on conflict (class_id, division) do update set cutoff_seconds = null, entries_count = excluded.entries_count;
    update horsegpt.results r
       set money_cents = coalesce((
         select round(d.purse_cents * (select coalesce(sum(p), 0) from unnest(d.payout_pcts[r.place : r.place + r.tie_count - 1]) p)
                      / 100.0 / r.tie_count)::bigint
         from horsegpt.class_divisions d
         where d.class_id = r.class_id and d.division = r.division and d.purse_cents is not null), r.money_cents)
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.place is not null;
  end if;
  if v_fast is not null then
    update horsegpt.results r
       set division = least(c.division_count, 1 + floor((r.time_seconds - v_fast) / c.d_split)::int) || 'D'
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.time_seconds is not null and r.no_time_code is null;
    with ranked as (
      select r.id, rank() over (partition by r.division order by r.time_seconds) pl,
             count(*) over (partition by r.division, r.time_seconds) tc
      from horsegpt.results r
      where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.division is not null)
    update horsegpt.results r set place = ranked.pl, tie_count = ranked.tc from ranked where ranked.id = r.id;
    insert into horsegpt.class_divisions (class_id, division, sort, cutoff_seconds, entries_count)
    select p_class, d.division, row_number() over (order by d.starts_at_seconds), d.starts_at_seconds,
           (select count(*) from horsegpt.results r where r.class_id = p_class and r.division = d.division
              and r.status in ('unofficial', 'official', 'corrected'))
    from horsegpt.d_cutoffs(v_fast, c.division_count, c.d_split) d
    on conflict (class_id, division) do update set cutoff_seconds = excluded.cutoff_seconds, entries_count = excluded.entries_count;
    -- money from the division purse and place percentages; tied places share the combined money
    update horsegpt.results r
       set money_cents = coalesce((
         select round(d.purse_cents * (select coalesce(sum(p), 0) from unnest(d.payout_pcts[r.place : r.place + r.tie_count - 1]) p)
                      / 100.0 / r.tie_count)::bigint
         from horsegpt.class_divisions d
         where d.class_id = r.class_id and d.division = r.division and d.purse_cents is not null), r.money_cents)
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.place is not null;
  end if;
  delete from horsegpt.result_payouts rp using horsegpt.results r
   where rp.result_id = r.id and r.class_id = p_class and rp.payee_role = 'rider' and r.status in ('unofficial', 'official', 'corrected');
  insert into horsegpt.result_payouts (result_id, payee_role, payee_name, payee_profile_id, amount_cents)
  select r.id, 'rider', r.rider_name, r.rider_profile_id, r.money_cents from horsegpt.results r
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.money_cents > 0;
  if p_official then
    update horsegpt.results r set status = 'official', as_of = current_date where r.class_id = p_class and r.status = 'unofficial';
  end if;
  update horsegpt.classes set status = case when p_official then 'final' else 'results_in' end where id = p_class;
  select count(*) into v_n from horsegpt.results r where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected');
  return v_n;
end $$;
