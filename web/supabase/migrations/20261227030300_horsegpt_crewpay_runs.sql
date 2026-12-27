-- CrewPay hours and pay runs: time cards from the barn clock with a yes on each, and a pay run that adds overtime by the state's rule. Nothing here moves money. Additive.
-- Undo: supabase/undo/UNDO_20261227030300_horsegpt_crewpay_runs.sql

-- ---------- Time cards ----------
-- What the barn clock holds for the crew and the team, with whether each stretch has a yes. An approved stretch is a line of work in Money, so hours live in one place.
create function horsegpt.crew_hours(p_barn uuid, p_from date, p_through date, p_tz text)
returns table (entry_id uuid, crew_id uuid, name text, clock_in timestamptz, clock_out timestamptz, day date, hours numeric, note text, ok_hours numeric, paid boolean, by_hour boolean, was_in timestamptz, was_out timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_barn is null or not horsegpt.money_can((select auth.uid()), p_barn, true) then raise exception 'HG_NOT_ALLOWED: needs money access' using errcode = '42501'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz) then raise exception 'HG_BAD_ZONE: that time zone is not known' using errcode = '22023'; end if;
  return query
  select t.id, c.id, coalesce(c.name, horsegpt.display_name(t.user_id), 'Somebody'), t.clock_in, t.clock_out, (t.clock_in at time zone p_tz)::date, round((extract(epoch from t.clock_out - t.clock_in) / 3600)::numeric, 2), t.note,
         w.qty, w.run_id is not null, coalesce(c.pay_by = 'hour', false), f.was_in, f.was_out
    from horsegpt.time_entries t
    left join lateral (select x.id, x.name, x.pay_by from horsegpt.money_crew x where x.barn_id = t.barn_id and x.user_id = t.user_id order by x.archived_at nulls first, x.created_at limit 1) c on true
    left join horsegpt.money_work w on w.time_entry_id = t.id
    -- The times as they were clocked, before the first fix.
    left join lateral (select x.was_in, x.was_out from horsegpt.crew_told x where x.kind = 'hours' and x.ref_id = t.id order by x.created_at limit 1) f on true
   where t.barn_id = p_barn and t.clock_in >= (p_from::timestamp at time zone p_tz) and t.clock_in < ((p_through + 1)::timestamp at time zone p_tz)
   order by 3, t.clock_in
   limit 2000;
end $$;

-- Says yes to clocked stretches: each becomes hours to pay, at the worker's pay today.
create function horsegpt.crew_hours_ok(p_entries uuid[], p_tz text)
returns integer language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not horsegpt.flag_on('app_crewpay') then raise exception 'HG_OFF: CrewPay is switched off' using errcode = '22023'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz) then raise exception 'HG_BAD_ZONE: that time zone is not known' using errcode = '22023'; end if;
  insert into horsegpt.money_work (crew_id, created_by, worked_on, qty, rate_cents, what, time_entry_id)
  select c.id, (select auth.uid()), (t.clock_in at time zone p_tz)::date, round((extract(epoch from t.clock_out - t.clock_in) / 3600)::numeric, 2), c.rate_cents, left(coalesce(nullif(btrim(t.note), ''), 'Clocked hours'), 200), t.id
    from horsegpt.time_entries t
    join lateral (select x.* from horsegpt.money_crew x where x.barn_id = t.barn_id and x.user_id = t.user_id order by x.archived_at nulls first, x.created_at limit 1) c on c.pay_by = 'hour'
   where t.id = any (p_entries[1:2000]) and t.clock_out is not null and round((extract(epoch from t.clock_out - t.clock_in) / 3600)::numeric, 2) > 0 and horsegpt.money_can((select auth.uid()), t.barn_id, true)
  on conflict (time_entry_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Takes the yes back while the hours aren't paid.
create function horsegpt.crew_hours_undo(p_entry uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.money_work w using horsegpt.money_crew c where c.id = w.crew_id and w.time_entry_id = p_entry and w.run_id is null and horsegpt.money_can(c.created_by, c.barn_id, true);
  if not found then raise exception 'HG_NOT_FOUND: those hours are paid already, or gone' using errcode = '22023'; end if;
end $$;

-- Fixes a wrong clock time before the yes. The old times are kept, and the worker is always told both.
create function horsegpt.crew_hours_fix(p_entry uuid, p_in timestamptz, p_out timestamptz, p_tz text)
returns void language plpgsql security definer set search_path = '' as $$
declare t horsegpt.time_entries%rowtype; v_as text := 'FMMon FMDD, FMHH12:MI AM';
begin
  if not horsegpt.flag_on('app_crewpay') then raise exception 'HG_OFF: CrewPay is switched off' using errcode = '22023'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz) then raise exception 'HG_BAD_ZONE: that time zone is not known' using errcode = '22023'; end if;
  select * into t from horsegpt.time_entries where id = p_entry for update;
  if t.id is null or not horsegpt.money_can((select auth.uid()), t.barn_id, true) then raise exception 'HG_NOT_FOUND: those hours are gone' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.money_work w where w.time_entry_id = t.id) then raise exception 'HG_HAS_YES: take back the yes first' using errcode = '22023'; end if;
  if p_in is null or p_out is null or p_out <= p_in or p_out > now() + interval '5 minutes' or p_out - p_in > interval '24 hours' then raise exception 'HG_BAD_TIMES: the end has to come after the start, within a day, and not in the future' using errcode = '22023'; end if;
  if p_in = t.clock_in and p_out is not distinct from t.clock_out then raise exception 'HG_SAME_TIMES: those are the times it already has' using errcode = '22023'; end if;
  insert into horsegpt.crew_told (user_id, barn_id, kind, ref_id, was_in, was_out, now_in, now_out) values (t.user_id, t.barn_id, 'hours', t.id, t.clock_in, t.clock_out, p_in, p_out);
  update horsegpt.time_entries set clock_in = p_in, clock_out = p_out where id = t.id;
  perform horsegpt.notify(t.user_id, 'barn', 'crew_hours_fixed', 'Your clocked hours were changed', 
    'Before: ' || to_char(t.clock_in at time zone p_tz, v_as) || coalesce(' to ' || to_char(t.clock_out at time zone p_tz, v_as), ', not clocked out') || '. Now: ' || to_char(p_in at time zone p_tz, v_as) || ' to ' || to_char(p_out at time zone p_tz, v_as) || '. If that is wrong, tell the ones who run the barn',
    '/crew/mine', (select auth.uid()), 'time_entry', t.id);
end $$;

-- ---------- Pay runs ----------
create table horsegpt.crew_runs (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  from_on date not null,
  through_on date not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'paid')),
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  paid_on date,
  paid_how text check (paid_how in ('cash', 'check', 'card', 'transfer', 'wallet', 'other')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (through_on >= from_on and through_on - from_on <= 366)
);
create unique index crew_runs_one_open_barn on horsegpt.crew_runs (barn_id) where barn_id is not null and status <> 'paid';
create unique index crew_runs_one_open_own on horsegpt.crew_runs (created_by) where barn_id is null and status <> 'paid';
create index crew_runs_by_idx on horsegpt.crew_runs (created_by, through_on desc);
create index crew_runs_barn_idx on horsegpt.crew_runs (barn_id, through_on desc) where barn_id is not null;
create index crew_runs_approved_idx on horsegpt.crew_runs (approved_by) where approved_by is not null;
comment on table horsegpt.crew_runs is 'One payday: the days it covers, who approved it and how it was paid. It writes down pay and moves no money.';

create table horsegpt.crew_run_lines (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references horsegpt.crew_runs (id) on delete cascade,
  crew_id uuid not null references horsegpt.money_crew (id) on delete cascade,
  hours numeric(8,2) not null default 0,
  overtime_hours numeric(8,2) not null default 0,
  double_hours numeric(8,2) not null default 0,
  work_cents bigint not null check (work_cents >= 0),
  extra_cents bigint not null default 0 check (extra_cents >= 0),
  add_cents bigint not null default 0 check (add_cents between 0 and 100000000),
  add_why text check (char_length(add_why) <= 200),
  off_cents bigint not null default 0 check (off_cents between 0 and 100000000),
  off_why text check (char_length(off_why) <= 200),
  total_cents bigint generated always as (work_cents + extra_cents + add_cents - off_cents) stored,
  weeks jsonb not null default '[]',
  flags text[] not null default '{}',
  work_key text not null,
  paid_id uuid references horsegpt.crewpay_runs (id) on delete set null,
  unique (run_id, crew_id),
  check (add_cents = 0 or char_length(btrim(coalesce(add_why, ''))) >= 2),
  check (off_cents = 0 or char_length(btrim(coalesce(off_why, ''))) >= 2)
);
create index crew_run_lines_crew_idx on horsegpt.crew_run_lines (crew_id);
create index crew_run_lines_paid_idx on horsegpt.crew_run_lines (paid_id) where paid_id is not null;
comment on table horsegpt.crew_run_lines is 'What one worker gets on one payday: hours, overtime, what was added or taken off and why. No tax is held back.';
alter table horsegpt.crew_runs enable row level security;
alter table horsegpt.crew_runs force row level security;
alter table horsegpt.crew_run_lines enable row level security;
alter table horsegpt.crew_run_lines force row level security;
create policy crew_runs_read on horsegpt.crew_runs for select to authenticated using ((select auth.uid()) is not null and horsegpt.money_can(created_by, barn_id, true));
create policy crew_run_lines_read on horsegpt.crew_run_lines for select to authenticated using (exists (select 1 from horsegpt.crew_runs r where r.id = run_id));
revoke all on horsegpt.crew_runs, horsegpt.crew_run_lines from public, anon, authenticated;
grant select on horsegpt.crew_runs, horsegpt.crew_run_lines to authenticated;
grant select, insert, update, delete on horsegpt.crew_runs, horsegpt.crew_run_lines to service_role;
-- What one payday gave a worker, with what was typed on it, as one text.
create function horsegpt.crew_pay_words(l horsegpt.crew_run_lines, p_through date)
returns text language sql stable set search_path = '' as $$
  select horsegpt.cash_dollars(l.total_cents) || ' for ' || trim_scale(l.hours) || ' hours through ' || p_through || case when l.add_cents > 0 then '. Added ' || horsegpt.cash_dollars(l.add_cents) else '' end || coalesce(': ' || l.add_why, '')
    || case when l.off_cents > 0 then '. Taken off ' || horsegpt.cash_dollars(l.off_cents) else '' end || coalesce(': ' || l.off_why, '');
$$;

-- ---------- The work week ----------
-- The first day of the work week a day is in. Each change of the week's first day counts from its own day on, so the week before it ends early.
create function horsegpt.crew_week_first(p_starts integer, p_changes jsonb, p_day date)
returns date language sql immutable set search_path = '' as $$
  select p_day - ((extract(dow from p_day)::int - coalesce((select (x ->> 'starts')::int from jsonb_array_elements(p_changes) x where (x ->> 'from')::date <= p_day order by (x ->> 'from')::date desc limit 1), p_starts) + 7) % 7);
$$;
-- Weeks that were paid keep their days. A new first day counts from the first such day that is not in the past and not in a week already paid here. With nothing paid yet it counts for every week.
create function horsegpt.crew_week_moved()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_last date; v_from date; v_all jsonb; v_now jsonb;
begin
  if new.week_starts = old.week_starts then return new; end if;
  select max(coalesce((j ->> 'through')::date, (j ->> 'week')::date + 6)) into v_last from horsegpt.crew_run_lines l join horsegpt.crew_runs r on r.id = l.run_id cross join lateral jsonb_array_elements(l.weeks) j
   where l.paid_id is not null and ((new.barn_id is not null and r.barn_id = new.barn_id) or (new.barn_id is null and r.barn_id is null and r.created_by = new.created_by));
  if v_last is null then new.week_changes := '[]'; return new; end if;
  v_all := case when jsonb_array_length(old.week_changes) = 0 then jsonb_build_array(jsonb_build_object('from', date '1900-01-01', 'starts', old.week_starts)) else old.week_changes end;
  -- A change that hasn't started yet is forgotten.
  select jsonb_agg(x order by (x ->> 'from')::date) into v_all from jsonb_array_elements(v_all) x where (x ->> 'from')::date <= greatest(v_last, current_date);
  v_now := v_all -> -1;
  if (v_now ->> 'starts')::int <> new.week_starts then
    v_from := greatest(v_last + 1, current_date, (v_now ->> 'from')::date + 7);
    v_from := v_from + (new.week_starts - extract(dow from v_from)::int + 7) % 7;
    v_all := v_all || jsonb_build_object('from', v_from, 'starts', new.week_starts);
  end if;
  new.week_changes := case when jsonb_array_length(v_all) = 1 then '[]' else v_all end;
  return new;
end $$;
create trigger crew_setup_week before update on horsegpt.crew_setup for each row execute function horsegpt.crew_week_moved();
create trigger crew_runs_touch before update on horsegpt.crew_runs for each row execute function horsegpt.touch_updated_at();

-- The rule for a state and kind of work on a day. A state without its own row goes by the federal one.
create function horsegpt.crew_rule_on(p_state text, p_kind text, p_on date)
returns horsegpt.crew_pay_rules language sql stable security definer set search_path = '' as $$
  select r.* from horsegpt.crew_pay_rules r where r.active and r.state in (p_state, 'US') and r.work_kind = p_kind and r.starts_on <= p_on
   order by r.state = 'US', r.starts_on desc limit 1;
$$;

-- Overtime and double hours of one week from its seven days, first day first. An hour never counts twice.
create function horsegpt.crew_week_split(p_days numeric[], r horsegpt.crew_pay_rules)
returns numeric[] language plpgsql immutable set search_path = '' as $$
declare h numeric; v_reg numeric; v_dbl numeric; v_ot numeric; t_reg numeric := 0; t_ot numeric := 0; t_dbl numeric := 0; v_all boolean := true;
begin
  for i in 1..7 loop v_all := v_all and coalesce(p_days[i], 0) > 0; end loop;
  for i in 1..7 loop
    h := coalesce(p_days[i], 0); v_dbl := 0; v_ot := 0;
    if r.seventh_day and v_all and i = 7 then
      v_ot := least(h, 8); v_dbl := h - v_ot; v_reg := 0;
    else
      if r.double_after is not null then v_dbl := greatest(h - r.double_after, 0); end if;
      if r.day_after is not null then v_ot := greatest(h - v_dbl - r.day_after, 0); end if;
      v_reg := h - v_dbl - v_ot;
    end if;
    t_reg := t_reg + v_reg; t_ot := t_ot + v_ot; t_dbl := t_dbl + v_dbl;
  end loop;
  if r.week_after is not null and t_reg > r.week_after then t_ot := t_ot + t_reg - r.week_after; end if;
  return array[t_ot, t_dbl];
end $$;

-- Overtime hours, double hours and the extra money in one week, counting only the work from one day through another.
create function horsegpt.crew_week_extra(p_crew uuid, p_first date, p_from date, p_through date, r horsegpt.crew_pay_rules)
returns numeric[] language plpgsql stable security definer set search_path = '' as $$
declare v_days numeric[]; v_avg numeric; v numeric[];
begin
  select sum(x.amount_cents) / sum(x.qty) into v_avg from horsegpt.money_work x where x.crew_id = p_crew and x.worked_on between greatest(p_first, p_from) and least(p_first + 6, p_through);
  if v_avg is null then return array[0, 0, 0]; end if;
  select array_agg(coalesce((select sum(x.qty) from horsegpt.money_work x where x.crew_id = p_crew and x.worked_on = p_first + d.i and x.worked_on between p_from and p_through), 0) order by d.i) into v_days from generate_series(0, 6) d(i);
  v := horsegpt.crew_week_split(v_days, r);
  return v || round(v[1] * (r.times - 1) * v_avg + v[2] * (r.double_times - 1) * v_avg);
end $$;

-- What one worker is owed through a day: unpaid work, plus the extra for overtime that no earlier pay run paid for those same weeks.
create function horsegpt.crew_owed(p_crew uuid, p_through date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c horsegpt.money_crew%rowtype; s horsegpt.crew_setup%rowtype; t horsegpt.crew_terms%rowtype; r horsegpt.crew_pay_rules%rowtype; w record;
  v_state text; v_kind text; v_start int; v_work bigint; v_hours numeric; v_key text; v_flags text[] := '{}'; v_weeks jsonb := '[]'; v_split numeric[]; v_changes jsonb; v_old date; v_end date; v_stub numeric[]; v_full numeric[]; v_rest numeric[]; v_both boolean; r_old horsegpt.crew_pay_rules%rowtype; v_due bigint; v_was bigint; v_was_ot numeric; v_was_dbl numeric;
  t_ot numeric := 0; t_dbl numeric := 0; t_extra bigint := 0;
begin
  select * into c from horsegpt.money_crew where id = p_crew;
  select * into t from horsegpt.crew_terms where crew_id = c.id;
  select * into s from horsegpt.crew_setup x where (c.barn_id is not null and x.barn_id = c.barn_id) or (c.barn_id is null and x.barn_id is null and x.created_by = c.created_by);
  v_state := coalesce(t.work_state, s.work_state); v_kind := coalesce(t.work_kind, s.work_kind); v_start := coalesce(s.week_starts, 0); v_changes := coalesce(s.week_changes, '[]');
  select coalesce(sum(x.amount_cents), 0), case when c.pay_by = 'hour' then coalesce(sum(x.qty), 0) else 0 end, md5(coalesce(string_agg(x.id || ':' || x.qty || ':' || x.rate_cents || ':' || x.worked_on, ',' order by x.id), ''))
    into v_work, v_hours, v_key from horsegpt.money_work x where x.crew_id = c.id and x.run_id is null and x.worked_on <= p_through;
  if horsegpt.crew_young(c.id) then v_flags := array_append(v_flags, 'under_18'); end if;
  if c.barn_id is not null and c.user_id is not null and c.pay_by = 'hour' and exists (select 1 from horsegpt.time_entries e where e.barn_id = c.barn_id and e.user_id = c.user_id and e.clock_in < (p_through + 1)::timestamptz and e.clock_in > p_through - 62
       and not exists (select 1 from horsegpt.money_work x where x.time_entry_id = e.id)) then v_flags := array_append(v_flags, 'hours_waiting'); end if;
  if c.worker_type = 'employee' and v_work > 0 then
    if c.pay_by <> 'hour' then v_flags := array_append(v_flags, 'not_by_hour');
    elsif t.no_overtime then v_flags := array_append(v_flags, 'no_overtime');
    elsif v_state is null or v_kind is null then v_flags := array_append(v_flags, 'no_setup');
    else
      for w in select k.wk, sum(k.qty) hrs, sum(k.amount_cents) cents from (select x.*, horsegpt.crew_week_first(v_start, v_changes, x.worked_on) wk from horsegpt.money_work x where x.crew_id = c.id and x.worked_on <= p_through) k
                group by k.wk having bool_or(k.run_id is null) or (v_changes @> jsonb_build_array(jsonb_build_object('from', k.wk)) and exists (select 1 from horsegpt.money_work x where x.crew_id = c.id and x.run_id is null and x.worked_on between k.wk - 6 and k.wk - 1 and x.worked_on <= p_through)) order by k.wk loop
        -- A rule that starts during the week counts for the whole week, which never pays less.
        r := horsegpt.crew_rule_on(v_state, v_kind, w.wk + 6);
        if r.state = 'US' and v_state <> 'US' and not 'state_not_listed' = any (v_flags) then v_flags := array_append(v_flags, 'state_not_listed'); end if;
        v_end := coalesce((select min((x ->> 'from')::date) - 1 from jsonb_array_elements(v_changes) x where (x ->> 'from')::date between w.wk + 1 and w.wk + 6), w.wk + 6); v_both := false;
        v_split := horsegpt.crew_week_extra(c.id, w.wk, w.wk, least(v_end, p_through), r);
        -- The week's first day changed here, so some days belong to the old week and to the new one. Both ways are worked out and the higher one is paid (29 CFR 778.302).
        v_old := horsegpt.crew_week_first(v_start, v_changes, w.wk - 1);
        if v_changes @> jsonb_build_array(jsonb_build_object('from', w.wk)) and v_old + 6 >= w.wk then
          r_old := horsegpt.crew_rule_on(v_state, v_kind, v_old + 6);
          v_stub := horsegpt.crew_week_extra(c.id, v_old, v_old, least(w.wk - 1, p_through), r_old); v_full := horsegpt.crew_week_extra(c.id, v_old, v_old, p_through, r_old); v_rest := horsegpt.crew_week_extra(c.id, w.wk, v_old + 7, p_through, r);
          v_both := true;
          if v_full[3] + v_rest[3] > v_stub[3] + v_split[3] then v_split := array[greatest(v_full[1] + v_rest[1] - v_stub[1], 0), greatest(v_full[2] + v_rest[2] - v_stub[2], 0), v_full[3] + v_rest[3] - v_stub[3]]; end if;
        end if;
        select coalesce(sum((j ->> 'extra_cents')::bigint), 0), coalesce(sum((j ->> 'overtime')::numeric), 0), coalesce(sum((j ->> 'double')::numeric), 0) into v_was, v_was_ot, v_was_dbl
          from horsegpt.crew_run_lines l cross join lateral jsonb_array_elements(l.weeks) j where l.crew_id = c.id and l.paid_id is not null and j ->> 'week' = w.wk::text;
        v_due := greatest(v_split[3]::bigint - v_was, 0);
        v_split[1] := greatest(v_split[1] - v_was_ot, 0); v_split[2] := greatest(v_split[2] - v_was_dbl, 0);
        t_ot := t_ot + v_split[1]; t_dbl := t_dbl + v_split[2]; t_extra := t_extra + v_due;
        v_weeks := v_weeks || jsonb_build_object('week', w.wk, 'through', v_end, 'both_ways', v_both, 'hours', w.hrs, 'overtime', v_split[1], 'double', v_split[2], 'extra_cents', v_due, 'rule_state', r.state, 'week_after', r.week_after, 'day_after', r.day_after, 'double_after', r.double_after,
          'seventh_day', r.seventh_day, 'times', r.times, 'double_times', r.double_times, 'work_kind', r.work_kind);
      end loop;
    end if;
  end if;
  return jsonb_build_object('hours', v_hours, 'overtime', t_ot, 'double', t_dbl, 'work_cents', v_work, 'extra_cents', t_extra, 'weeks', v_weeks, 'flags', to_jsonb(v_flags), 'work_key', v_key);
end $$;

-- Works out every line of a draft again from the hours as they are now. What was added or taken off by hand stays.
create function horsegpt.crew_run_lines_fill(p_run uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r horsegpt.crew_runs%rowtype;
begin
  select * into r from horsegpt.crew_runs where id = p_run;
  with owed as (
    select c.id, horsegpt.crew_owed(c.id, r.through_on) o from horsegpt.money_crew c
     where ((r.barn_id is not null and c.barn_id = r.barn_id) or (r.barn_id is null and c.barn_id is null and c.created_by = r.created_by))
       and exists (select 1 from horsegpt.money_work w where w.crew_id = c.id and w.run_id is null and w.worked_on <= r.through_on)),
  gone as (delete from horsegpt.crew_run_lines l where l.run_id = r.id and l.crew_id not in (select owed.id from owed))
  insert into horsegpt.crew_run_lines (run_id, crew_id, hours, overtime_hours, double_hours, work_cents, extra_cents, weeks, flags, work_key)
  select r.id, owed.id, (o ->> 'hours')::numeric, (o ->> 'overtime')::numeric, (o ->> 'double')::numeric, (o ->> 'work_cents')::bigint, (o ->> 'extra_cents')::bigint, o -> 'weeks', array(select jsonb_array_elements_text(o -> 'flags')), o ->> 'work_key' from owed
  on conflict (run_id, crew_id) do update set hours = excluded.hours, overtime_hours = excluded.overtime_hours, double_hours = excluded.double_hours, work_cents = excluded.work_cents, extra_cents = excluded.extra_cents, weeks = excluded.weeks, flags = excluded.flags, work_key = excluded.work_key;
end $$;

create function horsegpt.crew_run_mine(p_run uuid)
returns horsegpt.crew_runs language plpgsql security definer set search_path = '' as $$
declare r horsegpt.crew_runs%rowtype;
begin
  if not horsegpt.flag_on('app_crewpay') then raise exception 'HG_OFF: CrewPay is switched off' using errcode = '22023'; end if;
  select * into r from horsegpt.crew_runs where id = p_run for update;
  if r.id is null or not horsegpt.money_can(r.created_by, r.barn_id, true) then raise exception 'HG_NOT_FOUND: that pay run is gone' using errcode = '22023'; end if;
  return r;
end $$;

create function horsegpt.crew_run_start(p_barn uuid, p_from date, p_through date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.flag_on('app_crewpay') then raise exception 'HG_OFF: CrewPay is switched off' using errcode = '22023'; end if;
  if not horsegpt.money_can(v_me, p_barn, true) then raise exception 'HG_NOT_ALLOWED: needs money access' using errcode = '42501'; end if;
  if p_from is null or p_through is null or p_through < p_from or p_through - p_from > 366 then raise exception 'HG_BAD_DATES: the last day comes after the first, within a year' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.crew_runs x where x.status <> 'paid' and ((p_barn is not null and x.barn_id = p_barn) or (p_barn is null and x.barn_id is null and x.created_by = v_me))) then
    raise exception 'HG_OPEN_RUN: finish or delete the pay run you already started' using errcode = '22023';
  end if;
  insert into horsegpt.crew_runs (created_by, barn_id, from_on, through_on) values (v_me, p_barn, p_from, p_through) returning id into v_id;
  perform horsegpt.crew_run_lines_fill(v_id);
  if not exists (select 1 from horsegpt.crew_run_lines l where l.run_id = v_id) then raise exception 'HG_NOTHING: there is no unpaid work through that day' using errcode = '22023'; end if;
  return v_id;
end $$;

-- Adds money to a line, or takes some off, with the reason the worker reads.
create function horsegpt.crew_run_adjust(p_line uuid, p_add bigint, p_add_why text, p_off bigint, p_off_why text)
returns void language plpgsql security definer set search_path = '' as $$
declare r horsegpt.crew_runs%rowtype;
begin
  r := horsegpt.crew_run_mine((select l.run_id from horsegpt.crew_run_lines l where l.id = p_line));
  if r.status <> 'draft' then raise exception 'HG_APPROVED: open the pay run again to change it' using errcode = '22023'; end if;
  if (coalesce(p_add, 0) > 0 and char_length(btrim(coalesce(p_add_why, ''))) < 2) or (coalesce(p_off, 0) > 0 and char_length(btrim(coalesce(p_off_why, ''))) < 2) then
    raise exception 'HG_WHY: type what it is for. The worker reads it' using errcode = '22023';
  end if;
  update horsegpt.crew_run_lines set add_cents = coalesce(p_add, 0), add_why = nullif(left(btrim(p_add_why), 200), ''), off_cents = coalesce(p_off, 0), off_why = nullif(left(btrim(p_off_why), 200), '') where id = p_line;
end $$;

-- Refresh, approve, open again, delete, or write down as paid.
create function horsegpt.crew_run_mark(p_run uuid, p_to text, p_paid_on date default null, p_paid_how text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.crew_runs%rowtype; l record; v_pay jsonb;
begin
  r := horsegpt.crew_run_mine(p_run);
  if p_to = 'refresh' and r.status = 'draft' then
    perform horsegpt.crew_run_lines_fill(r.id);
  elsif p_to = 'delete' and r.status in ('draft', 'approved') then
    delete from horsegpt.crew_runs where id = r.id;
  elsif p_to = 'draft' and r.status = 'approved' then
    update horsegpt.crew_runs set status = 'draft', approved_by = null, approved_at = null where id = r.id;
  elsif p_to in ('approved', 'paid') and r.status = (case p_to when 'approved' then 'draft' else 'approved' end) then
    -- Nobody can add or change work for these people until this step is done.
    perform 1 from horsegpt.money_crew c where c.id in (select x.crew_id from horsegpt.crew_run_lines x where x.run_id = r.id) order by c.id for update;
    -- The first day of the work week stays put too.
    perform 1 from horsegpt.crew_setup x where (r.barn_id is not null and x.barn_id = r.barn_id) or (r.barn_id is null and x.barn_id is null and x.created_by = r.created_by) for share;
    if not exists (select 1 from horsegpt.crew_run_lines x where x.run_id = r.id) then raise exception 'HG_NOTHING: there is nobody to pay on this run' using errcode = '22023'; end if;
    for l in select x.*, c.name, c.user_id from horsegpt.crew_run_lines x join horsegpt.money_crew c on c.id = x.crew_id where x.run_id = r.id order by x.crew_id loop
      v_pay := horsegpt.crew_owed(l.crew_id, r.through_on);
      if v_pay ->> 'work_key' <> l.work_key or (v_pay ->> 'extra_cents')::bigint <> l.extra_cents then
        raise exception 'HG_CHANGED: the hours of % changed since. % and look at it once more', l.name, (case p_to when 'approved' then 'Press Work it out again' else 'Open the pay run again' end) using errcode = '22023';
      end if;
      if 'no_setup' = any (l.flags) then raise exception 'HG_SETUP: pick your state and the kind of work first, so overtime can be worked out' using errcode = '22023'; end if;
      if l.total_cents <= 0 then raise exception 'HG_NOTHING_LEFT: % would get nothing. Take off less', l.name using errcode = '22023'; end if;
      if p_to = 'approved' and (l.add_why is not null or l.off_why is not null) then
        perform horsegpt.crew_tell(l.user_id, r.barn_id, 'pay', r.id, (select horsegpt.crew_pay_words(x, r.through_on) from horsegpt.crew_run_lines x where x.id = l.id));
      end if;
      if p_to = 'paid' then
        v_pay := horsegpt.money_crew_pay(l.crew_id, r.through_on, p_paid_on, p_paid_how, l.total_cents);
        update horsegpt.crew_run_lines set paid_id = (v_pay ->> 'run_id')::uuid where id = l.id;
      end if;
      perform horsegpt.notify(l.user_id, 'barn', 'crew_pay_' || p_to, case p_to when 'approved' then 'Your pay was approved' else 'Your pay was marked paid' end, 'See the hours and how it adds up', '/crew/mine', v_me, 'crew_run', r.id);
    end loop;
    if p_to = 'approved' then update horsegpt.crew_runs set status = 'approved', approved_by = v_me, approved_at = now() where id = r.id;
    else update horsegpt.crew_runs set status = 'paid', paid_on = coalesce(p_paid_on, current_date), paid_how = p_paid_how where id = r.id; end if;
  else raise exception 'HG_STALE: that pay run already changed. Reload the page' using errcode = '22023'; end if;
end $$;
revoke all on function horsegpt.crew_pay_words(horsegpt.crew_run_lines, date), horsegpt.crew_week_first(integer, jsonb, date), horsegpt.crew_week_moved(), horsegpt.crew_week_extra(uuid, date, date, date, horsegpt.crew_pay_rules),
  horsegpt.crew_hours(uuid, date, date, text), horsegpt.crew_hours_ok(uuid[], text), horsegpt.crew_hours_undo(uuid), horsegpt.crew_hours_fix(uuid, timestamptz, timestamptz, text), horsegpt.crew_rule_on(text, text, date), horsegpt.crew_week_split(numeric[], horsegpt.crew_pay_rules),
  horsegpt.crew_owed(uuid, date), horsegpt.crew_run_lines_fill(uuid), horsegpt.crew_run_mine(uuid), horsegpt.crew_run_start(uuid, date, date), horsegpt.crew_run_adjust(uuid, bigint, text, bigint, text), horsegpt.crew_run_mark(uuid, text, date, text) from public, anon, authenticated;
grant execute on function horsegpt.crew_hours(uuid, date, date, text), horsegpt.crew_hours_ok(uuid[], text), horsegpt.crew_hours_undo(uuid), horsegpt.crew_hours_fix(uuid, timestamptz, timestamptz, text), horsegpt.crew_run_start(uuid, date, date), horsegpt.crew_run_adjust(uuid, bigint, text, bigint, text), horsegpt.crew_run_mark(uuid, text, date, text) to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('crew_runs', 'id', '{id}', 'financial_ledger_entry', 'crew_run', null, null, 'created_by', 'belongs_to', true, true, 'One payday, made a node when first looked up'),
  ('crew_run_lines', 'id', '{id}', 'financial_ledger_entry', 'crew_run_line', null, null, null, 'belongs_to', true, true, 'One worker''s pay on one payday, made a node when first looked up');
create trigger crew_runs_node after delete on horsegpt.crew_runs for each row execute function core.sync_node_trigger();
create trigger crew_run_lines_node after delete on horsegpt.crew_run_lines for each row execute function core.sync_node_trigger();
