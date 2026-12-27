-- Who can enter a class and how it is set up: horses with papers only, horse ages, rider ages that are really checked; the words a member agrees to.
-- Also every number, list and switch the files after this one go by, as Admin settings at their starting values.
-- Additive. Undo: supabase/undo/UNDO_20261225180500_horsegpt_events_who_can_enter.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('event_covers', to_jsonb('Indoor; Outdoor; Covered'::text), false, false, 'The choices for whether an arena is indoors. Separate them with semicolons.', 'text', null, null, 500, false, 'Indoor or outdoor', 'Events and entries', null),
  ('event_grounds', to_jsonb('Sand; Dirt; Clay; Sand and clay; Fiber footing; Grass; Turf'::text), false, false, 'The kinds of ground an office can pick for its event and members can filter by. Separate them with semicolons.', 'text', null, null, 1000, false, 'Kinds of ground', 'Events and entries', null),
  ('event_groups', to_jsonb('NBHA; WPRA; PRCA; AQHA; APHA; ApHC; NRHA; NCHA; NRCHA; USTRC; BBR; IBRA; USEF; USHJA; USDF; 4-H; FFA'::text), false, false, 'The associations members can filter events by. Separate them with semicolons.', 'text', null, null, 2000, false, 'Associations to filter by', 'Events and entries', null),
  ('event_registries', to_jsonb('AQHA; APHA; ApHC; Jockey Club; Arabian Horse Association; ABRA; PtHA; Pony of the Americas Club; USEF; Any breed registry'::text), false, false, 'The registries an office can ask for in a class for registered horses. Separate them with semicolons.', 'text', null, null, 2000, false, 'Horse registries', 'Events and entries', null),
  ('event_enter_words', to_jsonb('HorseGPT passes your entry to the show office. The show runs the event, sets its rules and decides on refunds.'::text), false, false, 'The line members agree to when they send an entry. Each entry keeps a mark of the words it agreed to, and the settings log keeps every old wording.', 'text', null, null, 600, false, 'Words shown when an entry is sent', 'Events and entries', null),
  ('event_card_fee_percent', '0'::jsonb, false, false, 'What HorseGPT adds to a card payment to an event, in hundredths of a percent: 250 is 2.5 percent. Shown as its own line before paying.', 'integer', 0, 2000, null, false, 'Card fee, part of the amount', 'Events and entries', 'hundredths of 1%'),
  ('event_card_fee_cents', '0'::jsonb, false, false, 'What HorseGPT adds to each card payment to an event, on top of the percent. Shown as its own line before paying.', 'integer', 0, 2000, null, false, 'Card fee, each payment', 'Events and entries', 'cents'),
  ('event_requests_per_day', '30'::jsonb, false, false, 'How many requests one member can send show offices a day: another horse, handing over an entry, credit or refund.', 'integer', 1, 1000, null, false, 'Requests to offices a day', 'Events and entries', 'requests'),
  ('event_find_confidence', '70'::jsonb, false, false, 'How sure the AI has to be that it read a real event before staff see it.', 'integer', 0, 100, null, false, 'How sure the AI must be', 'Events and entries', 'percent'),
  ('event_find_searches', to_jsonb('barrel race entries open next month Texas; barrel race entries open next month Oklahoma; open 4D barrel race flyer; ranch rodeo entry form; team roping jackpot upcoming; horse show prize list upcoming; cutting horse show upcoming entries; reining show upcoming entries'::text), false, false, 'What the background finder searches the web for. It takes the next ones in line each time. Separate them with semicolons.', 'text', null, null, 4000, false, 'Searches of the event finder', 'Events and entries', null),
  ('event_find_per_run', '2'::jsonb, false, false, 'How many of those searches the background finder makes each time the timed job runs.', 'integer', 1, 20, null, false, 'Searches each time', 'Events and entries', 'searches'),
  ('event_timer_reads_max', '100'::jsonb, false, false, 'The most readings a timer can send at once.', 'integer', 1, 1000, null, false, 'Timer readings at once', 'Events and entries', 'readings'),
  ('event_timer_longest_seconds', '600'::jsonb, false, false, 'A timer reading longer than this is treated as a mistake and left out.', 'integer', 5, 7200, null, false, 'Longest run a timer can send', 'Events and entries', 'seconds'),
  ('event_timers_per_event', '10'::jsonb, false, false, 'How many timers one event can have paired at a time.', 'integer', 1, 100, null, false, 'Timers per event', 'Events and entries', 'timers'),
  ('event_clips_max', '1000'::jsonb, false, false, 'How many run video links an office can add at once.', 'integer', 1, 5000, null, false, 'Run videos added at once', 'Events and entries', 'videos'),
  ('event_follows_max', '200'::jsonb, false, false, 'How many arenas and yearly shows one member can follow.', 'integer', 1, 5000, null, false, 'Arenas and shows followed', 'Events and entries', 'follows')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'events-entries', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('event_covers', 'event_grounds', 'event_groups', 'event_registries', 'event_enter_words', 'event_card_fee_percent', 'event_card_fee_cents', 'event_requests_per_day', 'event_find_confidence', 'event_find_searches', 'event_find_per_run', 'event_timer_reads_max', 'event_timer_longest_seconds', 'event_timers_per_event', 'event_clips_max', 'event_follows_max')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('event_finds_chat', false, false, 'Events the AI reads about while it searches the web for a member are kept for staff to check. Nothing shows to members until staff add it. Off until staff turn it on: each search that finds event pages uses the AI once more.'),
  ('event_finds_job', false, false, 'The timed job searches the web for new events and keeps them for staff to check. Off until the timed job runs on the live site; each search uses the AI accounts.'),
  ('event_timers', true, false, 'An office can pair laser timers that send start, split and finish times.'),
  ('event_timer_saves', true, false, 'A finish time saves the run as unofficial at once. Off, the office only sees the time on the timer card.'),
  ('event_requests', true, false, 'Members can ask the office to change a horse, hand an entry over, or for credit or a refund after a scratch.'),
  ('event_clips', true, false, 'Run videos from video partners show on a member''s own entries.')
on conflict (key) do nothing;

alter table horsegpt.classes
  add column if not exists registered_only boolean not null default false,
  add column if not exists registry text check (char_length(registry) <= 80),
  add column if not exists min_horse_age integer check (min_horse_age between 0 and 60),
  add column if not exists max_horse_age integer check (max_horse_age between 0 and 60);
alter table horsegpt.entries
  add column if not exists rider_age integer check (rider_age between 0 and 120),
  add column if not exists horse_reg_number text check (char_length(horse_reg_number) <= 60),
  add column if not exists horse_registered boolean,
  add column if not exists words_key text check (char_length(words_key) <= 12);
grant insert (registered_only, registry, min_horse_age, max_horse_age), update (registered_only, registry, min_horse_age, max_horse_age) on horsegpt.classes to authenticated;
grant insert (rider_age, horse_reg_number), update (rider_age, horse_reg_number) on horsegpt.entries to authenticated;
comment on column horsegpt.entries.horse_registered is 'True with papers on file or a number given, false in a class for registered horses without either, empty when nobody asked. The name is never changed.';

create or replace function horsegpt.event_words_key()
returns text language sql stable security definer set search_path = '' as $$
  select left(md5(coalesce(horsegpt.setting('event_enter_words') #>> '{}', '')), 12);
$$;

-- Runs after entries_guard. The office and staff can enter anyone; a member gets the reason in words.
create or replace function horsegpt.entry_fits_class()
returns trigger language plpgsql security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; a record; v_office boolean := horsegpt.can_staff_event(new.event_id); v_age integer; v_horse boolean;
begin
  select * into c from horsegpt.classes where id = new.class_id;
  select x.registered, x.registry_ref, coalesce(x.foal_year, extract(year from x.foaled_on)::int) foal_year into a from horsegpt.animals x where x.id = new.animal_id;
  new.horse_reg_number := nullif(btrim(new.horse_reg_number), '');
  new.horse_registered := case when coalesce(a.registered, false) or nullif(btrim(coalesce(a.registry_ref, '')), '') is not null or new.horse_reg_number is not null then true when c.registered_only then false end;
  if tg_op = 'INSERT' and (select auth.uid()) is not null then new.words_key := horsegpt.event_words_key(); end if;
  if v_office then return new; end if;
  -- a new rider's name or a note is not a new horse: an entry from before a horse rule can still change those
  v_horse := tg_op = 'INSERT' or (new.animal_id, new.horse_name, new.horse_reg_number, new.class_id, new.entrant_id) is distinct from (old.animal_id, old.horse_name, old.horse_reg_number, old.class_id, old.entrant_id);
  if v_horse and c.registered_only and not new.horse_registered then
    raise exception 'HG_NOT_REGISTERED: this class is for registered horses' using errcode = '22023';
  end if;
  -- asked again only when the rider or the person entering changes, so an entry from before ages were asked can still change its horse
  if (c.min_age is not null or c.max_age is not null) and (tg_op = 'INSERT' or (new.rider_age, new.rider_name, new.entrant_id) is distinct from (old.rider_age, old.rider_name, old.entrant_id)) then
    if new.rider_age is null then raise exception 'HG_RIDER_AGE_MISSING: add the rider''s age' using errcode = '22023'; end if;
    if new.rider_age < coalesce(c.min_age, 0) or new.rider_age > coalesce(c.max_age, 200) then raise exception 'HG_RIDER_AGE: the rider is outside the ages for this class' using errcode = '22023'; end if;
  end if;
  if v_horse and a.foal_year is not null and (c.min_horse_age is not null or c.max_horse_age is not null) then
    -- every horse turns a year older on January 1
    select extract(year from e.starts_on)::int - a.foal_year into v_age from horsegpt.events e where e.id = new.event_id;
    if v_age < coalesce(c.min_horse_age, 0) or v_age > coalesce(c.max_horse_age, 200) then raise exception 'HG_HORSE_AGE: the horse is % at this show, outside the ages for this class', v_age using errcode = '22023'; end if;
  end if;
  return new;
end $$;
create trigger entries_guard_fits before insert or update of animal_id, horse_name, horse_reg_number, rider_name, rider_age, class_id on horsegpt.entries for each row execute function horsegpt.entry_fits_class();

-- Several entries in one go, now with the rider's age and the horse's registration number.
create or replace function horsegpt.entries_send(p_event uuid, p_lines jsonb, p_agreed boolean default false)
returns uuid[] language plpgsql security invoker set search_path = '' as $$
declare v_ids uuid[] := '{}'; v_id uuid; l record;
begin
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'HG_EMPTY' using errcode = '22023'; end if;
  if jsonb_array_length(p_lines) > horsegpt.event_enter_max() then raise exception 'HG_TOO_MANY: % at once', horsegpt.event_enter_max() using errcode = '22023'; end if;
  for l in select x.* from jsonb_to_recordset(p_lines) x(class_id uuid, animal_id uuid, horse_name text, rider_name text, start_pref text, team_role text, notes text, rider_age integer, horse_reg_number text) loop
    if exists (select 1 from horsegpt.entries n where n.class_id = l.class_id and n.entrant_id = (select auth.uid()) and n.status not in ('scratched', 'cancelled')
               and (n.animal_id = l.animal_id or (l.animal_id is null and lower(n.horse_name) = lower(btrim(l.horse_name)))) and lower(coalesce(n.rider_name, '')) = lower(coalesce(btrim(l.rider_name), ''))) then
      raise exception 'HG_ALREADY_IN: % is already in that class', coalesce(l.horse_name, 'that horse') using errcode = '22023';
    end if;
    insert into horsegpt.entries (event_id, class_id, animal_id, horse_name, rider_name, start_pref, team_role, notes, rider_age, horse_reg_number, terms_agreed_at)
    values (p_event, l.class_id, l.animal_id, left(nullif(btrim(l.horse_name), ''), 120), left(nullif(btrim(l.rider_name), ''), 120),
            case when l.start_pref in ('early', 'middle', 'late') then l.start_pref else 'none' end, case when l.team_role in ('header', 'heeler') then l.team_role end,
            left(nullif(btrim(l.notes), ''), 500), l.rider_age, left(nullif(btrim(l.horse_reg_number), ''), 60), case when p_agreed then now() end)
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;
  return v_ids;
end $$;

revoke all on function horsegpt.event_words_key(), horsegpt.entry_fits_class() from public, anon, authenticated;
