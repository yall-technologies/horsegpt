-- Every class shows its own rules: who can enter, the horse's age, fees, divisions, splits, payout and carry-over. Two places state them today:
-- the class name itself ("Youth 17 & Under 4D, $500 Added"), read by records.class_names (who, ages, divisions) and records.class_rule_words (the rest), and the class lists some sites publish beside the
-- results (raw.classes, raw.barrelentrypro_classes). Each rule keeps the words it came from. A rule nobody states is answered as missing, with the
-- question for the producer; it is never worked out or guessed. No result row changes.
-- Runs after 20261224_records_14_prca.sql, in one transaction. Undo: UNDO_20261224_records_15_class_rules.sql.
set local statement_timeout = 0;

create table records.rule_kinds (
  kind text primary key, label text not null, needed boolean not null, ask text not null, sort integer not null unique, is_on boolean not null default true,
  row_uuid uuid not null default gen_random_uuid() unique);
comment on column records.rule_kinds.needed is 'A class page says so when no source states this one.';
insert into records.rule_kinds (kind, label, needed, ask, sort) values
  ('who', 'Who can enter', true, 'Who can enter this class?', 10),
  ('rider_age', 'Rider age', false, 'What ages can enter, and as of what date?', 20),
  ('horse_age', 'Horse', false, 'Does the horse have to be a certain age, or new to barrels?', 30),
  ('entry_fee', 'Entry fee', true, 'What does it cost to enter?', 40),
  ('added_money', 'Added money', false, 'Is there added money? How much?', 50),
  ('divisions', 'Divisions', true, 'How many divisions does it have?', 60),
  ('splits', 'Time splits', true, 'How far apart are the divisions?', 70),
  ('payout', 'Payout', true, 'What percent pays back, and how many places?', 80),
  ('carry_over', 'Carry-over', false, 'Can a time carry over from another class?', 90);

create table records.class_rule_words (
  id text primary key, step integer not null unique, kind text not null references records.rule_kinds, pattern text not null, says text not null, note text not null,
  is_on boolean not null default true, row_uuid uuid not null default gen_random_uuid() unique);
comment on column records.class_rule_words.says is 'What the class page prints. \1 is the first bracket of the pattern. The first step that reads a kind wins.';
insert into records.class_rule_words (step, id, kind, pattern, says, note) values
  (10, 'earned_under', 'who', '(rider or horse \(at least one of the two\) must be under \$[0-9,]+)', '\1 won', 'money won limit, both named'),
  (20, 'members_only', 'who', '\m((?:[a-z]+ )?members only)\M', '\1', 'members only'),
  (30, 'non_members', 'who', '\mnon-?members?\M', 'Non-members', 'the non-member side of a class'),
  (40, 'money_and_under', 'who', '(?:amateur|novice|limited)[a-z ]* (\$[0-9,]+ (?:and|&) under)', '\1 won', 'money won limit'),
  (100, 'born_before', 'rider_age', '\m(\d+ years of age or (?:younger|older) as of [a-z]+ \d+(?:st|nd|rd|th)?)', '\1', 'age as of a date'),
  (200, 'horse_years', 'horse_age', '\m((?:[2-9] ?& ?)?[2-9]) ?-? ?(?:y\.?/?o\.?|yr\.? olds?|year olds?)\M', '\1 years old', '4 yo'),
  (210, 'futurity', 'horse_age', '\mfuturity\M', 'Futurity horse', 'futurity'),
  (220, 'derby', 'horse_age', '\mderby\M', 'Derby horse', 'derby'),
  (230, 'maturity', 'horse_age', '\mmaturity\M', 'Maturity horse', 'maturity'),
  (240, 'new_horse', 'horse_age', '\m(rookie|novice|green) horse\M', '\1 horse', 'new to barrels'),
  (300, 'fee', 'entry_fee', '\mentry ?fee:? *(\$[0-9][0-9,.]*[0-9])', '\1', 'Entry Fee: $25'),
  (310, 'no_fee', 'entry_fee', '\(no fee\)', 'None', 'no fee'),
  (400, 'added', 'added_money', '(\$ ?[0-9][0-9,.]*(?: ?k)?) *(?:added|add)\M', '\1', '$500 added'),
  (600, 'split_seconds', 'splits', '(½|1/2|[0-9]*\.?[0-9]+) ?(?:-| )?sec(?:ond)?s? splits?', '\1 second', '1 second split'),
  (610, 'standard_splits', 'splits', '\mstandard splits?\M', 'Standard splits', 'standard splits'),
  (700, 'payback', 'payout', '\m([0-9]{2,3}) ?% ?(?:pay ?back|payout)', '\1% paid back', '100% payback'),
  (800, 'carry', 'carry_over', '\mnon-?carry ?overs?\M', 'No', 'no carry-over'),
  (805, 'carried_only', 'carry_over', '\m((?:carry ?over|roll) only)\M', '\1', 'roll only: the class takes carried times'),
  (810, 'time_carries', 'carry_over', '\mtime carries if entered ([a-z]+)', 'Time carries if entered in \1', 'time carries'),
  (820, 'carry_over', 'carry_over', '\m(?:carry ?over|roll ?over)\M', 'Yes', 'carry over');

create table records.class_rules (
  row_uuid uuid primary key default gen_random_uuid(), platform text not null, event_ref text not null default '', class_key text not null,
  kind text not null references records.rule_kinds, says text not null, words text not null, source text not null check (source in ('class name', 'class list')),
  source_url text, unique (platform, event_ref, class_key, kind, source));
comment on column records.class_rules.event_ref is 'Empty when the class name itself says it, so it holds wherever that name is printed.';
alter table records.rule_kinds enable row level security;
alter table records.class_rule_words enable row level security;
alter table records.class_rules enable row level security;
revoke all on records.rule_kinds, records.class_rule_words, records.class_rules from public, anon, authenticated;

-- One class for the whole list of it: results print the division, the round or NT behind the name ("Open 4D 2D", "Youth 3D | Youth 3D | R1").
create function records.class_key(p_name text, p_division text) returns text language sql immutable set search_path to '' as $f$
  select lower(btrim(regexp_replace(case when p_name like '%|%' then split_part(p_name, '|', 1)
    else regexp_replace(regexp_replace(p_name, '\sNT$', '', 'i'), '(\s-)?\s' || coalesce(p_division, '-') || '$', '', 'i') end, '\s+', ' ', 'g'))) $f$;

create function records.read_class_rules() returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer;
begin
  drop table if exists pg_temp.named;
  delete from records.class_rules;
  create temp table named on commit drop as
    select platform, records.class_key(printed_name, division) key, max(who) who, max(ages) ages, max(divisions) divisions
    from records.class_names where counts = 'Run' group by 1, 2;
  insert into records.class_rules (platform, class_key, kind, says, words, source)
  select distinct on (platform, key, kind) platform, key, kind, upper(left(says, 1)) || substr(says, 2), words, 'class name' from (
    select c.platform, c.key, w.kind, w.step, m.words, regexp_replace(m.words, w.pattern, w.says, 'i') says
    from named c join records.class_rule_words w on w.is_on
    cross join lateral (select (regexp_match(c.key, '(' || w.pattern || ')', 'i'))[1] words) m where m.words is not null
    union all select c.platform, c.key, v.kind, 5000, c.key, v.says
    from named c cross join lateral (values ('who', c.who), ('rider_age', c.ages), ('divisions', c.divisions::text)) v(kind, says) where v.says is not null) x
  order by platform, key, kind, step;
  -- what the site's own class list says
  insert into records.class_rules (platform, event_ref, class_key, kind, says, words, source, source_url)
  select distinct on (l.platform, l.event_ref, l.key, v.kind) l.platform, l.event_ref, l.key, v.kind, v.says, v.says, 'class list', l.source_url
  from (select source_platform platform, event_id event_ref, records.class_key(class, null) key, records.money_said(entry_fee) fee, records.money_said(added_money) added,
      null::int divisions, null::text splits, null::text payout, source_url from raw.classes where event_id is not null and nullif(btrim(class), '') is not null
    union all
    select 'BarrelEntryPro', event_id::text, records.class_key(class_name, null), records.money_said(entry_fee::text), records.money_said(added_money::text), num_divisions::int,
      (select string_agg(key || ' ' || value || ' s', ', ' order by key) from jsonb_each_text(to_jsonb(time_splits))),
      concat_ws(', ', (100 - producer_retain_pct::numeric)::text || '% paid back', places_paid || ' places'), source_url from raw.barrelentrypro_classes) l
  cross join lateral (values ('entry_fee', l.fee), ('added_money', l.added), ('divisions', l.divisions::text), ('splits', l.splits), ('payout', l.payout)) v(kind, says)
  where nullif(v.says, '') is not null order by l.platform, l.event_ref, l.key, v.kind, (l.divisions is null), l.source_url;
  select count(*) into n from records.class_rules;
  return n;
end $f$;

-- "$35" from "35.00"; nothing from a nought, because a list prints 0 both for free and for not filled in.
create function records.money_said(p_text text) returns text language sql immutable set search_path to '' as $f$
  select case when p_text ~ '^\s*\$?\s*[0-9][0-9,]*(\.[0-9]+)?\s*$' and regexp_replace(p_text, '[^0-9.]', '', 'g')::numeric > 0
    then '$' || regexp_replace(to_char(regexp_replace(p_text, '[^0-9.]', '', 'g')::numeric, 'FM999,999,990.00'), '\.00$', '') end $f$;

-- One event's classes: the rules a source states, and the needed ones none does, each with the question for the producer.
create function public.horsegpt_class_rules(p_key text, p_src text, p_ref text)
returns table (class_name text, rules jsonb, missing jsonb)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_src <> 'barrel' then return; end if;
  return query
  select c.class_name,
    coalesce(jsonb_agg(jsonb_build_object('kind', k.kind, 'label', k.label, 'says', r.says, 'source', r.source, 'source_url', r.source_url) order by k.sort) filter (where r.says is not null), '[]'),
    coalesce(jsonb_agg(jsonb_build_object('kind', k.kind, 'label', k.label, 'ask', k.ask) order by k.sort) filter (where r.says is null), '[]')
  from (select x.class_name, coalesce(x.source_platform, '') platform, max(coalesce(x.source_event_id, '')) event_ref
    from horsegpt_read.names_event_rows(p_ref) x where x.class_name is not null and x.counts_as is null group by 1, 2) c
  left join records.class_names n on n.platform = c.platform and n.printed_name = c.class_name
  cross join records.rule_kinds k
  left join lateral (select cr.says, cr.source, cr.source_url from records.class_rules cr where cr.platform = c.platform and cr.kind = k.kind
    and cr.class_key = records.class_key(c.class_name, n.division) and cr.event_ref in (c.event_ref, '') order by cr.event_ref = '' limit 1) r on true
  where k.is_on and (r.says is not null or k.needed) group by 1 order by 1 limit 1000;
end $f$;
revoke all on function records.class_key(text, text), records.money_said(text), records.read_class_rules() from public, anon, authenticated;
revoke all on function public.horsegpt_class_rules(text, text, text) from public, authenticated;
grant execute on function public.horsegpt_class_rules(text, text, text) to anon, service_role;
select records.read_class_rules();
