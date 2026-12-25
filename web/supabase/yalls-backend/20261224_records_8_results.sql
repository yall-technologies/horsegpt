-- One column list for results. Files 1 to 7 of "records" gave places, events and producers one shared list; this adds the horse, the person,
-- the class and the run, so every results source is read into the same columns. The name a horse is registered under, the name it is called in
-- the barn, and the name as the source printed it are three different fields: a source fills only the one it states.
-- A class name often holds four things at once ("Saturday Open 5D": the day, the class, how many divisions). records.class_words says how each
-- is read, line by line, and can be edited; records.class_names keeps what was read for every class name we hold. No result row changes.
-- Run inside one transaction (psql --single-transaction). Undo: UNDO_20261224_records_8_results.sql.
set local statement_timeout = 0;

alter table records.fields drop constraint fields_entity_kind_check;
alter table records.fields add constraint fields_entity_kind_check
  check (entity_kind in ('place', 'event', 'producer', 'horse', 'person', 'class', 'result'));

insert into records.fields (entity_kind, field_key, label, data_type, needed_for_complete, ask_who, ask_prompt, sort) values
  ('horse', 'printed_name', 'Name as the source printed it', 'text', true, 'nobody', null, 10),
  ('horse', 'registered_name', 'Registered name', 'text', true, 'owner', 'What name is on the papers?', 20),
  ('horse', 'barn_name', 'Barn name', 'text', false, 'owner', 'What do you call this horse at home?', 30),
  ('horse', 'reg_number', 'Registration number', 'text', true, 'owner', 'What is the registration number?', 40),
  ('horse', 'registry', 'Registry', 'text', false, 'owner', 'Which registry is it with?', 50),
  ('horse', 'foal_year', 'Year foaled', 'number', false, 'owner', 'What year was this horse foaled?', 60),
  ('horse', 'sire', 'Sire', 'text', false, 'owner', null, 70),
  ('horse', 'dam', 'Dam', 'text', false, 'owner', null, 80),
  ('horse', 'dam_sire', 'Sire of the dam', 'text', false, 'owner', null, 90),
  ('horse', 'owner', 'Owner', 'text', false, 'owner', 'Do you own this horse?', 100),
  ('horse', 'breeder', 'Breeder', 'text', false, 'owner', null, 110),
  ('horse', 'source_id', 'Number the source gives this horse', 'text', false, 'nobody', null, 120),
  ('person', 'full_name', 'Full name', 'text', true, 'owner', null, 10),
  ('person', 'first_name', 'First name', 'text', false, 'nobody', null, 20),
  ('person', 'last_name', 'Last name', 'text', false, 'nobody', null, 30),
  ('person', 'city', 'Town', 'text', false, 'owner', null, 40),
  ('person', 'state', 'State or province', 'text', false, 'owner', null, 50),
  ('person', 'member_number', 'Member number', 'text', false, 'owner', null, 60),
  ('person', 'source_id', 'Number the source gives this person', 'text', false, 'nobody', null, 70),
  ('class', 'printed_name', 'Class as the source printed it', 'text', true, 'producer', null, 10),
  ('class', 'sport', 'Sport', 'text', true, 'producer', 'Barrels, poles or something else?', 20),
  ('class', 'who', 'Who it is for', 'text', true, 'producer', 'Open, youth, senior, futurity?', 30),
  ('class', 'ages', 'Ages', 'text', false, 'producer', 'What ages could enter?', 35),
  ('class', 'day', 'Day', 'text', false, 'producer', null, 40),
  ('class', 'session', 'Session or section', 'text', false, 'producer', null, 50),
  ('class', 'divisions', 'How many divisions', 'number', false, 'producer', 'How many divisions did it have?', 60),
  ('class', 'side_pot', 'Side pot', 'text', false, 'producer', null, 70),
  ('result', 'go_round', 'Go-round', 'text', false, 'nobody', null, 10),
  ('result', 'division', 'Division', 'text', false, 'nobody', null, 20),
  ('result', 'place', 'Place', 'text', false, 'nobody', null, 30),
  ('result', 'time', 'Time', 'number', false, 'nobody', null, 40),
  ('result', 'score', 'Score', 'number', false, 'nobody', null, 50),
  ('result', 'money', 'Money won', 'number', false, 'nobody', null, 60),
  ('result', 'points', 'Rider points', 'number', false, 'nobody', null, 70),
  ('result', 'horse_points', 'Horse points', 'number', false, 'nobody', null, 80),
  ('result', 'draw', 'Draw', 'text', false, 'nobody', null, 90),
  ('result', 'run_date', 'Date of the run', 'date', false, 'nobody', null, 100),
  ('result', 'counts', 'Real run, or practice', 'text', true, 'nobody', null, 110)
on conflict (entity_kind, field_key) do nothing;

insert into records.settings (key, value, note) values
  ('class_split_most', 5, 'a name such as "Open 4D" beside an "Open 1D" is division 4 only while it holds at most this many times the runs of the 1D')
on conflict (key) do nothing;

-- How a class name is read. part = which column the word fills; not_when = the same word meaning something else. Lowest rank wins inside a part.
create table records.class_words (
  id text primary key, part text not null check (part in ('counts', 'sport', 'who', 'day', 'session', 'side_pot', 'go_round')),
  value text not null, words text not null, not_when text, rank integer not null default 100, unless_raced boolean not null default false, is_on boolean not null default true,
  note text, updated_by text not null default 'seed', updated_at timestamptz not null default now(), row_uuid uuid not null default gen_random_uuid() unique);
comment on table records.class_words is 'Reads the parts of a class name (day, class, side pot, go-round). Regular expressions, any case.';
comment on column records.class_words.unless_raced is 'Left out when most runs of the class have a time or anyone was paid: a warm-up race that pays is a race, one with neither is practice.';
insert into records.class_words (id, part, value, words, not_when, rank, note) values
  ('exhibition', 'counts', 'Exhibition', '\me(xh|x)ibi|\mexhibs?\M|\mexb\M|\mexos?\M|\mexpos?\M|\mtimed? only', null, 10, 'a practice run, never a result'),
  ('warm_up', 'counts', 'Warm-up', '\mwarm[ -]?ups?\M', null, 20, 'a practice run'),
  ('order_only', 'counts', 'Running order', 'running order only', null, 5, 'a draw list, nobody ran yet'),
  ('practice', 'counts', 'Practice', '\m(training|ride) session\M', null, 35, null),
  ('test_horse', 'counts', 'Test run', '\mteste? ?hors?e?\M|\mteste? (aberta|domingo|escol)|\mth (p[oó]s|am|premiado|s[aá]b|sext|quint|quart|ter|dom|seg)', null, 40, 'Brazil: the show rules on sgpsistema.com say it does not count as a run (não será computada como passada)'),
  ('barrels', 'sport', 'Barrels', '\mbarrels?\M|\mbarrles\M|barrelrac|tr[eê]s tambores', null, 5, 'a class that says barrels is barrels, whatever else its name holds'),
  ('poles', 'sport', 'Poles', '\mpoles?\M|\mbalizas?\M|pole bending', null, 10, null),
  ('breakaway', 'sport', 'Breakaway', '\mbreakaway\M', null, 20, null),
  ('goats', 'sport', 'Goat tying', '\mgoats?\M', null, 30, null),
  ('tie_down', 'sport', 'Tie-down roping', '\mtie[ -]?down\M', null, 40, null),
  ('stake', 'sport', 'Stake race', '\mstake race\M', '\m(high|hi|super|sweep) ?stake', 50, null),
  ('five_barrels', 'sport', 'Five barrels', 'cinco tambores', null, 60, null),
  ('team_roping', 'sport', 'Team roping', '\mteam roping\M', null, 42, null),
  ('dummy_roping', 'sport', 'Dummy roping', '\mdummy roping\M', null, 44, null),
  ('roping', 'sport', 'Roping', '\mroping\M', null, 46, null),
  ('steer_wrestling', 'sport', 'Steer wrestling', '\msteer wrestling\M', null, 62, null),
  ('steer_stopping', 'sport', 'Steer stopping', '\msteer stopping\M', null, 64, null),
  ('bull_riding', 'sport', 'Bull riding', '\mbull riding\M', null, 66, null),
  ('flags', 'sport', 'Flag race', '\mflags?\M', null, 68, null),
  ('keyhole', 'sport', 'Keyhole race', '\mkeyhole\M', null, 70, null),
  ('arena_race', 'sport', 'Arena race', '\marena race\M', null, 72, null),
  ('relay', 'sport', 'Relay race', '\mrelay race\M', null, 74, null),
  ('ranch_horse', 'sport', 'Ranch horse', '\mranch (reining|riding|trail|handling)\M', null, 76, null),
  ('futurity', 'who', 'Futurity', '\mfuturit(y|ies)\M|\mfut\M|potro do futuro', null, 10, null),
  ('derby', 'who', 'Derby', '\mderby\M', null, 20, null),
  ('maturity', 'who', 'Maturity', '\mmaturity\M', null, 30, null),
  ('peewee', 'who', 'Peewee', '\mpee ?wees?\M|\mpw\M|\mmini\M|\mmirim\M|\mkids?\M', null, 40, null),
  ('youth', 'who', 'Youth', '\myouth\M|\myth\M|\mjovem\M|\mjuveni(l|le)\M|\minfantil\M', null, 50, null),
  ('junior', 'who', 'Junior', '\mjuniors?\M|\mjr\M|j[uú]nior', '\mjuniors? horse', 60, null),
  ('senior', 'who', 'Senior', '\mseniors?\M|\msr\M|s[eê]nior|\mmaster\M|\mprime\M', '\m(seniors?|sr) horse', 70, null),
  ('novice_horse', 'who', 'Novice horse', '\mnovice horse\M|cavalo iniciante|\mgreen\M', null, 80, null),
  ('novice', 'who', 'Novice', '\mnovice\M|\mrookie\M|principiante|iniciante', null, 90, null),
  ('amateur', 'who', 'Amateur', '\mamateurs?\M|\mamador\M|\mnon[ -]?pro\M', null, 100, null),
  ('ladies', 'who', 'Women', '\mladies\M|\mgirls?\M|\mwomen''?s?\M|\mfeminino\M', null, 110, null),
  ('men', 'who', 'Men', '\mm[ae]n''?s?\M|\mboys?\M|\mmasc\M|\mmasculino\M', null, 120, null),
  ('adult', 'who', 'Adult', '\madults?\M', null, 130, null),
  ('open', 'who', 'Open', '\mopen\M|\mop\M|\maberta\M', null, 140, null),
  ('mon', 'day', 'Monday', 'monday|\mmon\M|\msegunda\M', null, 10, null),
  ('tue', 'day', 'Tuesday', 'tuesday|\mtues?\M|\mter[cç]a\M', null, 20, null),
  ('wed', 'day', 'Wednesday', 'wednesday|\mwed\M|\mquarta\M', null, 30, null),
  ('thu', 'day', 'Thursday', 'thursday|\mthu(rs?)?\M|\mquinta\M', null, 40, null),
  ('fri', 'day', 'Friday', 'friday|\mfri\M|\msexta\M', null, 50, null),
  ('sat', 'day', 'Saturday', 'saturday|\msat\M|\ms[aá]bado\M', null, 60, null),
  ('sun', 'day', 'Sunday', 'sunday|\msun\M|\mdomingo\M', null, 70, null),
  ('morning', 'session', 'Morning', '\mmorning\M|\mam\M', null, 10, null),
  ('afternoon', 'session', 'Afternoon', '\mafternoon\M', null, 20, null),
  ('evening', 'session', 'Evening', '\mevening\M|\mnight\M|\mpm\M', null, 30, null),
  ('slack', 'session', 'Slack', '\mslack\M', null, 40, null),
  ('performance', 'session', 'Performance', '\mperformance\M', null, 50, null),
  ('side_pot', 'side_pot', 'Side pot', '\mside[ -]?pots?\M', null, 10, null),
  ('bonus', 'side_pot', 'Bonus', '\mbonus\M', null, 20, null),
  ('incentive', 'side_pot', 'Incentive', '\mincentives?\M|future fortunes|\mpbrip\M', null, 7, 'the same run, paid again by an incentive program'),
  ('xtra', 'side_pot', 'BBR X-Tra', '\mx-?tra\M', null, 5, null),
  ('slot', 'side_pot', 'Slot race', '\mslot\M', null, 30, null),
  ('average', 'go_round', 'Average', '\maverages?\M|\mavg\M|\maggregate\M', null, 10, null),
  ('short_go', 'go_round', 'Short go', '\mshort[ -]?(go|round)\M', null, 20, null),
  ('finals', 'go_round', 'Finals', '\mfinals?\M', '\mfinals? (rodeo|qualif)|national finals|(world|circuit|permit|state) finals', 30, null),
  ('go_1', 'go_round', '1', '\m(1st|first) (long )?(go|round|rd)\M|\m(round|go) ?(1|one)\M|\m1 ?go\M', null, 40, null),
  ('go_2', 'go_round', '2', '\m(2nd|second) (long )?(go|round|rd)\M|\m(round|go) ?(2|two)\M|\m2 ?go\M', null, 50, null),
  ('go_3', 'go_round', '3', '\m(3rd|third) (long )?(go|round|rd)\M|\m(round|go) ?(3|three)\M|\m3 ?go\M', null, 60, null);

-- SGP files everything under "Barrel Race - " or "Três Tambores - ", poles and flags too; a sponsor in brackets is not the class either.
create function records.class_plain(p_name text) returns text language sql immutable set search_path to '' as $f$
  select regexp_replace(regexp_replace(p_name, '^(barrel race|tr[eê]s tambores) - ', '', 'i'), '\(sponsor[^)]*\)', '', 'gi') $f$;

create function records.class_ages(p_name text) returns text language sql immutable set search_path to '' as $f$
  select string_agg(lower(btrim(m[1])), ', ' order by o) from regexp_matches(p_name,
    '(\m[0-9]{1,2} ?(?:&|and|or|\+) ?(?:under|over|up|u|o)\M|\m[0-9]{1,2}u\M|\m[0-9]{2} ?- ?[0-9]{2}\M(?! ?/)|\m[0-9]{2}\+|\m[0-9] ?(?:yo|year olds?)\M)', 'gi') with ordinality r(m, o) $f$;

create function records.class_base(p_name text) returns text language sql immutable set search_path to '' as $f$
  select lower(btrim(regexp_replace(p_name, '\m[1-9]\s?D\M(?!.*\m[1-9]\s?D\M)', '', 'i'), ' -.()|')) $f$;
-- "Open 5D" has five divisions; "Youth 4D 2D" is division 2 of four. "Futurity 2D" is division 2 when the same source also prints
-- "Futurity 1D" (p_split true), because nobody holds a race with one division. A lone "2D" with no 1D beside it stays unread, and so does a
-- name that has a 1D beside it but holds far more runs than one division would (p_split null): it may be the whole class.
create function records.class_divisions(p_name text, p_split boolean, out divisions int, out division text) language sql immutable set search_path to '' as $f$
  with d as (select array_agg((m)[1]::int order by o) a from regexp_matches(p_name, '\m([1-9])\s?D\M', 'gi') with ordinality r(m, o)),
  k as (select a, cardinality(a) n, records.class_base(p_name) <> '' more from d)
  select case when n = 1 and more and p_split is false and a[1] > 1 then a[1] when n > 1 and a[1] >= a[n] and a[1] > 1 then a[1] end,
         case when n = 1 and (p_split or more and a[1] = 1) then a[1] || 'D' when n > 1 and a[1] >= a[n] and a[1] > 1 then a[n] || 'D' end from k $f$;

create table records.class_names (
  id uuid primary key default gen_random_uuid(), platform text not null, printed_name text not null, counts text not null default 'Run',
  sport text, who text, ages text, day text, session text, side_pot text, go_round text, divisions integer, division text, runs integer not null default 0,
  read_at timestamptz not null default now(), unique (platform, printed_name));
comment on table records.class_names is 'Every class name a source printed, read into its parts by records.class_words. Rebuilt by records.read_class_names().';

-- A class can be for more than one group and run over more than one day, so those parts keep every word that fits; the others keep the first.
create function records.read_class_names() returns integer language plpgsql security definer set search_path to '' set work_mem to '64MB' as $f$
declare n integer; v_most numeric := (select value from records.settings where key = 'class_split_most');
begin
  drop table if exists pg_temp.printed, pg_temp.hits;
  create temp table printed on commit drop as
    select g.platform, g.name, g.runs,
      -- "Warm Up Race NT" holds the no-times of "Warm Up Race 1D": the same race
      bool_or(g.raced) over (partition by g.platform, regexp_replace(records.class_base(g.name), ' nt$', '')) raced, records.class_plain(g.name) plain,
      case when max(g.ones) over same is null then false when g.runs <= max(g.ones) over same * v_most then true end split
    from (select coalesce(source_platform, '') platform, class_name name, count(*)::int runs, case when class_name ~* '\m1\s?D\M' then count(*) end ones,
            (count(time_sec) * 2 > count(*) or max(payout) > 0) is true raced
          from barrel_db.results where class_name is not null group by 1, 2) g window same as (partition by g.platform, records.class_base(g.name));
  -- one word at a time over all the names: a pattern is then worked out once, not once per name. The sport falls back on the heading
  create temp table hits on commit drop as
    select h.platform, h.name, w.part, w.value, w.rank + h.heading rank from records.class_words w cross join lateral (
      select p.platform, p.name, case when w.part = 'sport' and not (p.plain ~* w.words and (w.not_when is null or p.plain !~* w.not_when)) then 1000 else 0 end heading
      from pg_temp.printed p cross join lateral (select case when w.part = 'counts' then p.plain else p.name end said) s
      where s.said ~* w.words and (w.not_when is null or s.said !~* w.not_when) and not (w.unless_raced and p.raced) offset 0) h where w.is_on;
  insert into records.class_names as c (platform, printed_name, counts, sport, who, ages, day, session, side_pot, go_round, divisions, division, runs)
  select r.platform, r.name, coalesce(k.counts, 'Run'), k.sport, k.who, records.class_ages(r.name), k.day, k.session, k.side_pot, k.go_round, d.divisions, d.division, r.runs
  from pg_temp.printed r cross join lateral records.class_divisions(r.name, r.split) d
  left join (select h.platform, h.name,
      (array_agg(h.value order by h.rank) filter (where h.part = 'counts'))[1] counts, (array_agg(h.value order by h.rank) filter (where h.part = 'sport'))[1] sport,
      string_agg(h.value, ', ' order by h.rank) filter (where h.part = 'who') who, string_agg(h.value, ', ' order by h.rank) filter (where h.part = 'day') "day",
      (array_agg(h.value order by h.rank) filter (where h.part = 'session'))[1] "session", string_agg(h.value, ', ' order by h.rank) filter (where h.part = 'side_pot') side_pot,
      (array_agg(h.value order by h.rank) filter (where h.part = 'go_round'))[1] go_round
    from pg_temp.hits h group by 1, 2) k on (k.platform, k.name) = (r.platform, r.name)
  on conflict (platform, printed_name) do update set (counts, sport, who, ages, day, session, side_pot, go_round, divisions, division, runs, read_at)
    = (excluded.counts, excluded.sport, excluded.who, excluded.ages, excluded.day, excluded.session, excluded.side_pot, excluded.go_round, excluded.divisions, excluded.division, excluded.runs, now())
    where (c.counts, c.sport, c.who, c.ages, c.day, c.session, c.side_pot, c.go_round, c.divisions, c.division, c.runs)
      is distinct from (excluded.counts, excluded.sport, excluded.who, excluded.ages, excluded.day, excluded.session, excluded.side_pot, excluded.go_round, excluded.divisions, excluded.division, excluded.runs);
  get diagnostics n = row_count; return n;
end $f$;

alter table records.class_words enable row level security; alter table records.class_names enable row level security;
revoke all on records.class_words, records.class_names from public, anon, authenticated;
revoke all on function records.class_plain(text), records.class_ages(text), records.class_base(text), records.class_divisions(text, boolean), records.read_class_names() from public, anon, authenticated;
update records.class_words set unless_raced = true where id = 'warm_up';
create trigger log_class_words after update or delete on records.class_words for each row execute function records.log_change();
select records.read_class_names();
