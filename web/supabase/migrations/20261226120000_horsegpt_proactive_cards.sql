-- Cards that think ahead, made from the member's own records with no AI: Coggins, care, shows, entries closing, program dates, winnings,
-- horses waiting to be claimed and facts that are missing. Each card can be finished, put off, or its kind turned off.
-- Undo: web/supabase/undo/UNDO_20261226120000_horsegpt_proactive_cards.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('proactive_care_days', '7'::jsonb, false, true, 'How many days ahead a card says care is coming due.', 'integer', 1, 90, null, false, 'Care card, days ahead', 'DaySheet', 'days'),
  ('proactive_overdue_days', '30'::jsonb, false, true, 'How long a card keeps showing care that is late.', 'integer', 0, 365, null, false, 'Late care card, days', 'DaySheet', 'days'),
  ('proactive_coggins_days', '30'::jsonb, false, true, 'How many days ahead a card says a Coggins runs out.', 'integer', 1, 180, null, false, 'Coggins card, days ahead', 'DaySheet', 'days'),
  ('proactive_show_days', '14'::jsonb, false, true, 'How many days before a show the plan and papers cards start.', 'integer', 1, 120, null, false, 'Show cards, days ahead', 'DaySheet', 'days'),
  ('proactive_deadline_days', '7'::jsonb, false, true, 'How many days before entries close or a program payment is due a card shows.', 'integer', 1, 90, null, false, 'Deadline card, days ahead', 'DaySheet', 'days'),
  ('proactive_win_days', '14'::jsonb, false, true, 'How many days a card shows new winnings.', 'integer', 1, 90, null, false, 'Winnings card, days', 'DaySheet', 'days'),
  ('proactive_missing_min', '3'::jsonb, false, true, 'How many facts must be missing on a horse before a card asks for them.', 'integer', 1, 8, null, false, 'Missing facts before a card', 'DaySheet', 'facts'),
  ('proactive_snooze_days', '3'::jsonb, false, true, 'How many days a card stays away when a member puts it off.', 'integer', 1, 60, null, false, 'Put a card off, days', 'DaySheet', 'days'),
  ('proactive_cards_max', '12'::jsonb, false, true, 'The most cards one member sees at a time.', 'integer', 1, 50, null, false, 'Cards at a time', 'DaySheet', 'cards'),
  ('proactive_refresh_minutes', '30'::jsonb, false, true, 'How long before opening the cards looks through the records again.', 'integer', 0, 1440, null, false, 'Look again after', 'DaySheet', 'minutes')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'proactive-ai', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key like 'proactive\_%'
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('proactive_cards', true, false, 'Cards that think ahead, made from each member''s own records. Off: no new cards, and none are shown.')
on conflict (key) do nothing;
insert into horsegpt.proactive_triggers (slug, label, throttle_per_day, watch_kind) values
  ('coggins_for_show', 'Coggins needed for a show', 3, 'coggins'),
  ('show_plan', 'Plan a show day', 3, 'showday'),
  ('program_due', 'Program payments', 3, 'showday'),
  ('missing_facts', 'Facts missing on a horse', 3, 'claim')
on conflict (slug) do nothing;

alter table horsegpt.proactive_nudges
  add column if not exists dedupe_key text, add column if not exists subject text, add column if not exists facts text[] not null default '{}',
  add column if not exists due_on date, add column if not exists ask text, add column if not exists snooze_until timestamptz,
  add column if not exists closed_as text, add column if not exists closed_at timestamptz;
create unique index if not exists proactive_nudges_once on horsegpt.proactive_nudges (user_id, dedupe_key);

alter table horsegpt.proactive_opt_in add column if not exists muted_kinds text[] not null default '{}', add column if not exists looked_at timestamptz;

-- What a member's own records say should be on a card today. Only their own horses, entries and saved shows are read.
create or replace function horsegpt._proactive_found(p_user uuid)
returns table (slug text, dedupe_key text, subject text, facts text[], due_on date, href text, ask text)
language sql stable security definer set search_path = '' as $$
  with mine as (select a.* from horsegpt.animals a where a.owner_id = p_user and a.hidden_at is null),
  named as (select m.id, coalesce(nullif(btrim(m.barn_name), ''), m.name) as nick from mine m),
  care as (
    select distinct on (c.animal_id, c.kind) c.id, c.animal_id, c.kind, c.next_due_on, c.expires_on, k.name as kind_name
      from horsegpt.care_records c join mine m on m.id = c.animal_id join horsegpt.care_record_kinds k on k.kind = c.kind and k.area_code = c.area_code
     order by c.animal_id, c.kind, c.occurred_on desc, c.created_at desc),
  shows as (
    select en.id, en.animal_id, e.id as event_id, e.name, e.slug, e.starts_on from horsegpt.entries en join horsegpt.events e on e.id = en.event_id
     where en.entrant_id = p_user and en.status in ('pending', 'entered', 'paid') and e.hidden_at is null and e.status <> 'cancelled'
       and e.starts_on between current_date and current_date + horsegpt.setting_int('proactive_show_days', 14)),
  gaps as (
    select m.id, array_remove(array[
      case when nullif(m.breed, '') is null then 'Breed' end, case when coalesce(m.sex, 'unknown') = 'unknown' then 'Sex' end,
      case when m.foal_year is null and m.foaled_on is null then 'Year born' end, case when nullif(m.color, '') is null then 'Color' end,
      case when nullif(m.sire, '') is null then 'Sire' end, case when nullif(m.dam, '') is null then 'Dam' end,
      case when m.registered and nullif(m.registry_ref, '') is null then 'Registration number' end, case when m.photo_path is null then 'Photo' end], null) as missing
      from mine m where not m.unnamed)
  select 'coggins_expiring', 'coggins_expiring:' || c.id, n.nick, '{}'::text[], c.expires_on, '/care/' || c.animal_id, 'What do I need to do to get a new Coggins test for ' || n.nick || '?'
    from care c join named n on n.id = c.animal_id
   where c.kind = 'coggins' and c.expires_on between current_date - horsegpt.setting_int('proactive_overdue_days', 30) and current_date + horsegpt.setting_int('proactive_coggins_days', 30)
  union all
  select 'coggins_for_show', 'coggins_for_show:' || s.animal_id || ':' || s.event_id, n.nick, array[s.name], s.starts_on, '/care/' || s.animal_id, 'What papers does ' || n.nick || ' need for ' || s.name || '?'
    from (select distinct animal_id, event_id, name, starts_on from shows where animal_id is not null) s join named n on n.id = s.animal_id
   where not exists (select 1 from care c where c.animal_id = s.animal_id and c.kind = 'coggins' and c.expires_on >= s.starts_on)
  union all
  select 'care_due', 'care_due:' || c.id, n.nick, array[c.kind_name], c.next_due_on, '/care/' || c.animal_id, 'When is ' || n.nick || ' due for care, and what should I get done first?'
    from care c join named n on n.id = c.animal_id
   where c.next_due_on between current_date - horsegpt.setting_int('proactive_overdue_days', 30) and current_date + horsegpt.setting_int('proactive_care_days', 7)
     and (c.kind <> 'coggins' or c.expires_on is null)
  union all
  select 'show_plan', 'show_plan:' || s.event_id, s.name, '{}'::text[], s.starts_on, '/showday', 'Help me plan my day at ' || s.name || '.'
    from (select distinct event_id, name, starts_on from shows) s
   where not exists (select 1 from horsegpt.show_day_plans p where p.owner_id = p_user and p.event_id = s.event_id)
  union all
  select 'showday_closing', 'showday_closing:' || e.id, e.name, '{}'::text[], e.entries_close_at::date, '/events/' || e.slug, 'What do I need to enter ' || e.name || '?'
    from horsegpt.event_saves v join horsegpt.events e on e.id = v.event_id
   where v.user_id = p_user and e.hidden_at is null and e.status = 'published' and e.entries_close_at between now() and now() + make_interval(days => horsegpt.setting_int('proactive_deadline_days', 7))
     and not exists (select 1 from horsegpt.entries en where en.event_id = e.id and en.entrant_id = p_user and en.status not in ('scratched', 'cancelled'))
  union all
  select 'program_due', 'program_due:' || pe.id || ':' || d.id, n.nick, array[pr.name, d.label], d.due_on, '/horses/' || n.id, 'What is due for ' || n.nick || ' in ' || pr.name || '?'
    from horsegpt.program_enrollments pe join named n on n.id = pe.animal_id join horsegpt.programs pr on pr.id = pe.program_id join horsegpt.program_deadlines d on d.program_id = pr.id
   where pe.paid_status not in ('paid', 'not_needed') and (d.applies_year is null or pe.year is null or d.applies_year = pe.year)
     and d.due_on between current_date and current_date + horsegpt.setting_int('proactive_deadline_days', 7)
  union all
  select 'earnings_win', 'earnings_win:' || r.id, n.nick, array[e.name, '$' || to_char(r.money_cents / 100.0, 'FM999,999,990.00')], e.starts_on, '/horses/' || n.id, 'How has ' || n.nick || ' done this season?'
    from horsegpt.results r join named n on n.id = r.animal_id join horsegpt.events e on e.id = r.event_id
   where r.status in ('official', 'corrected') and r.money_cents > 0 and r.created_at > now() - make_interval(days => horsegpt.setting_int('proactive_win_days', 14))
  union all
  select 'missing_facts', 'missing_facts:' || g.id, n.nick, g.missing, null::date, '/horses/' || g.id || '/edit', 'What can you find about ' || n.nick || '?'
    from gaps g join named n on n.id = g.id where cardinality(g.missing) >= horsegpt.setting_int('proactive_missing_min', 3);
$$;

create or replace function horsegpt.proactive_refresh()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_new int := 0; v_wait int := horsegpt.setting_int('proactive_refresh_minutes', 30); v_muted text[];
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('proactive_cards') then return 0; end if;
  insert into horsegpt.proactive_opt_in as o (user_id, looked_at) values (v_me, now())
    on conflict (user_id) do update set looked_at = now() where o.looked_at is null or o.looked_at <= now() - make_interval(mins => v_wait)
    returning o.muted_kinds into v_muted;
  if v_muted is null then return 0; end if;
  with found as materialized (
    select f.* from horsegpt._proactive_found(v_me) f
    union all
    select 'claim_ready', 'claim_ready:' || m.animal_id, m.horse_name, '{}'::text[], null::date, '/setup/claim', null from horsegpt.lane1_matched_horses() m where m.route = 'ready'),
  gone as (  -- a card whose reason is gone closes by itself, and comes back if the reason does
    update horsegpt.proactive_nudges n set status = 'skipped', closed_as = 'gone', closed_at = now()
     where n.user_id = v_me and n.status = 'queued' and n.dedupe_key is not null and not exists (select 1 from found f where f.dedupe_key = n.dedupe_key)),
  again as (
    update horsegpt.proactive_nudges n set subject = f.subject, facts = f.facts, due_on = f.due_on, href = f.href, ask = f.ask, status = 'queued', closed_as = null, closed_at = null
      from found f where n.user_id = v_me and n.dedupe_key = f.dedupe_key and (n.status = 'queued' or n.closed_as = 'gone')),
  fresh as (
    select x.*, row_number() over (partition by x.slug order by x.due_on nulls last, x.dedupe_key) as nth from found x
     where x.slug <> all (v_muted) and not exists (select 1 from horsegpt.proactive_nudges had where had.user_id = v_me and had.dedupe_key = x.dedupe_key))
  insert into horsegpt.proactive_nudges (user_id, trigger_id, status, channel, card_title, dedupe_key, subject, facts, due_on, href, ask)
  select v_me, t.id, 'queued', 'daysheet', t.label, f.dedupe_key, f.subject, f.facts, f.due_on, f.href, f.ask
    from fresh f join horsegpt.proactive_triggers t on t.slug = f.slug and t.status = 'active'
   where f.nth <= t.throttle_per_day - (select count(*) from horsegpt.proactive_nudges d where d.user_id = v_me and d.trigger_id = t.id and d.created_at >= horsegpt.quota_day_start())
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_new = row_count;
  return v_new;
end $$;

create or replace function horsegpt.proactive_cards()
returns table (id uuid, slug text, label text, subject text, facts text[], due_on date, href text, ask text)
language sql stable security definer set search_path = '' as $$
  select n.id, t.slug, coalesce(n.card_title, t.label), n.subject, n.facts, n.due_on, n.href, n.ask
    from horsegpt.proactive_nudges n join horsegpt.proactive_triggers t on t.id = n.trigger_id
   where n.user_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.flag_on('proactive_cards') and n.status = 'queued' and t.status = 'active'
     and (n.snooze_until is null or n.snooze_until <= now())
     and not exists (select 1 from horsegpt.proactive_opt_in o where o.user_id = n.user_id and t.slug = any (o.muted_kinds))
   order by n.due_on nulls last, n.created_at limit horsegpt.setting_int('proactive_cards_max', 12);
$$;

create or replace function horsegpt.proactive_act(p_card uuid, p_act text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_act not in ('done', 'dismiss', 'snooze', 'undo') then raise exception 'HG_BAD_VALUE: done, dismiss, snooze or undo' using errcode = '22023'; end if;
  update horsegpt.proactive_nudges n
     set status = case p_act when 'done' then 'sent' when 'dismiss' then 'skipped' else 'queued' end,
         closed_as = case p_act when 'done' then 'done' when 'dismiss' then 'dismissed' end,
         closed_at = case when p_act in ('done', 'dismiss') then now() end,
         snooze_until = case when p_act = 'snooze' then now() + make_interval(days => horsegpt.setting_int('proactive_snooze_days', 3)) end
   where n.id = p_card and n.user_id = (select auth.uid());
  if not found then raise exception 'HG_NOT_FOUND: that card is gone' using errcode = '22023'; end if;
end $$;

create or replace function horsegpt.proactive_kinds()
returns table (slug text, label text, muted boolean)
language sql stable security definer set search_path = '' as $$
  select t.slug, t.label, exists (select 1 from horsegpt.proactive_opt_in o where o.user_id = (select auth.uid()) and t.slug = any (o.muted_kinds))
    from horsegpt.proactive_triggers t
   where horsegpt.is_member() and t.status = 'active' and t.slug in ('care_due', 'coggins_expiring', 'coggins_for_show', 'showday_closing', 'show_plan', 'program_due', 'earnings_win', 'claim_ready', 'missing_facts')
   order by t.label;
$$;

create or replace function horsegpt.proactive_mute(p_slug text, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.proactive_triggers t where t.slug = p_slug) then raise exception 'HG_NOT_FOUND: no such kind of card' using errcode = '22023'; end if;
  insert into horsegpt.proactive_opt_in as o (user_id, muted_kinds) values (v_me, case when p_on then array[p_slug] else '{}'::text[] end)
    on conflict (user_id) do update set updated_at = now(), muted_kinds = array_remove(o.muted_kinds, p_slug) || case when p_on then array[p_slug] else '{}'::text[] end;
end $$;

revoke all on function horsegpt._proactive_found(uuid), horsegpt.proactive_refresh(), horsegpt.proactive_cards(), horsegpt.proactive_act(uuid, text), horsegpt.proactive_kinds(), horsegpt.proactive_mute(text, boolean) from public, anon, authenticated;
grant execute on function horsegpt.proactive_refresh(), horsegpt.proactive_cards(), horsegpt.proactive_act(uuid, text), horsegpt.proactive_kinds(), horsegpt.proactive_mute(text, boolean) to authenticated;
