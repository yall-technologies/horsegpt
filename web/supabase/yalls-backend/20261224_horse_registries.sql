-- One horse is often registered with more than one association (Quarter Horse and Paint, Paint and Appaloosa, Thoroughbred and Quarter
-- Horse), so its results can sit on two pages. Every night this compares horse pages by name, sire, dam, foal year, sex and registration
-- number and puts likely pairs, with the reason, on the list Admin already has: Same person, same horse, Horses. It never joins, renames
-- or removes a horse, and never touches a pair someone has decided. Undo: UNDO_20261224_horse_registries.sql

create table if not exists horsegpt_read.ent_registry (
  code text primary key, name text not null, breeds text[] not null default '{}', letters text[] not null default '{}', from_no bigint,
  row_uuid uuid not null default gen_random_uuid() unique);
comment on table horsegpt_read.ent_registry is 'How to tell which association gave a number: letters in front, then breed, then numbers only that association has reached.';
create table if not exists horsegpt_read.ent_horse_pair (
  slug_a text not null, slug_b text not null, two_registries boolean not null default false, found_at timestamptz not null default now(),
  row_uuid uuid not null default gen_random_uuid() unique, primary key (slug_a, slug_b));
comment on table horsegpt_read.ent_horse_pair is 'The pairs on the review list that the nightly horse compare put there, so it only ever changes its own.';
alter table horsegpt_read.ent_registry enable row level security;
alter table horsegpt_read.ent_horse_pair enable row level security;
revoke all on horsegpt_read.ent_registry, horsegpt_read.ent_horse_pair from public, anon, authenticated;
insert into horsegpt_read.ent_registry (code, name, breeds, letters, from_no) values
  ('AQHA', 'American Quarter Horse Association', '{quarter horse,american quarter horse}', '{}', 2000000),
  ('AQHA appendix', 'American Quarter Horse Association, appendix', '{}', '{X,XO}', null),
  ('APHA', 'American Paint Horse Association', '{paint}', '{}', null),
  ('ApHC', 'Appaloosa Horse Club', '{appaloosa}', '{}', null),
  ('Jockey Club', 'The Jockey Club', '{thoroughbred}', '{}', null),
  ('AHA', 'Arabian Horse Association', '{arabian}', '{}', null),
  ('ABQM', 'Brazilian Quarter Horse Association', '{}', '{P,PO,M,B,BRSB}', null)
on conflict (code) do nothing;
insert into pipeline.settings (key, value, note) values
  ('horse_same_name', 0.7, 'horses: how alike two names must be, 0 to 1, when both parents match'),
  ('horse_same_parent', 0.6, 'horses: how alike two spellings of a sire or dam must be to count as one'),
  ('horse_long_name', 8, 'horses: a name with this many letters or more can stand on one matching parent')
on conflict (key) do nothing;
insert into pipeline.settings (key, value, note) values
  ('horse_crowd', 6, 'horses: a name with one parent, or a number, held by more pages than this is a filler and is skipped')
on conflict (key) do nothing;

-- the digits of a registration number, or nothing when it is a word, too short or one digit repeated
create or replace function horsegpt_read.registry_no(p text) returns text language sql immutable set search_path to '' as $f$
  select case when length(d) >= 5 and d !~ '^(.)\1*$' then ltrim(d, '0') end from (select regexp_replace(p, '[^0-9]', '', 'g') d) x $f$;
create or replace function horsegpt_read.registry_of(p_no text, p_breed text) returns text language sql stable set search_path to '' as $f$
  select r.code from horsegpt_read.ent_registry r, (select upper(substring(btrim(p_no) from '^[A-Za-z]+')) letters, horsegpt_read.registry_no(p_no) no) n
  where n.no is not null and (n.letters = any (r.letters) or (n.letters is null and (lower(p_breed) = any (r.breeds) or n.no::numeric >= r.from_no)))
  order by n.letters = any (r.letters) desc nulls last, lower(p_breed) = any (r.breeds) desc nulls last limit 1 $f$;

-- same: one horse. check: a person should look. different: two horses, or not enough to say.
create or replace function horsegpt_read.horse_compare(name_a text, sire_a text, dam_a text, year_a int, mare_a boolean, reg_a text, no_a text,
  name_b text, sire_b text, dam_b text, year_b int, mare_b boolean, reg_b text, no_b text, out verdict text, out why text)
language sql stable set search_path to 'public', 'extensions', 'pg_temp' as $f$
  with cfg as materialized (select max(value) filter (where key = 'horse_same_name') nm, max(value) filter (where key = 'horse_same_parent') pr,
      max(value) filter (where key = 'horse_long_name') ln from pipeline.settings where key in ('horse_same_name', 'horse_same_parent', 'horse_long_name')),
  sq as (select regexp_replace(lower(name_a), '[^a-z0-9]', '', 'g') na, regexp_replace(lower(name_b), '[^a-z0-9]', '', 'g') nb,
      nullif(regexp_replace(lower(sire_a), '[^a-z0-9]', '', 'g'), '') sa, nullif(regexp_replace(lower(sire_b), '[^a-z0-9]', '', 'g'), '') sb,
      nullif(regexp_replace(lower(dam_a), '[^a-z0-9]', '', 'g'), '') da, nullif(regexp_replace(lower(dam_b), '[^a-z0-9]', '', 'g'), '') db),
  t as (select na = nb same_nm, similarity(na, nb) alike, length(na) >= cfg.ln long, similarity(sa, sb) >= cfg.pr sr, similarity(da, db) >= cfg.pr dr, abs(year_a - year_b) yr,
      mare_a <> mare_b sx, coalesce(no_a = no_b and reg_a = reg_b, false) one_no, coalesce(no_a <> no_b and reg_a = reg_b, false) clash, cfg.nm from sq, cfg),
  s as (select t.*, coalesce(sr, false)::int + coalesce(dr, false)::int kin from t)
  select case
      when s.one_no then case when s.same_nm or s.alike >= s.nm or s.kin = 2 then 'same' else 'check' end
      when s.clash or s.sx then case when s.same_nm and s.kin = 2 then 'check' else 'different' end
      when s.same_nm and s.kin = 2 then 'same'
      when s.same_nm and s.long and ((s.dr and coalesce(s.yr, 0) <= 1) or (s.sr and s.yr = 0)) then 'same'
      when s.alike >= s.nm and s.kin = 2 and coalesce(s.yr, 0) = 0 then 'same'
      when s.same_nm and (s.kin > 0 or s.yr = 0) then 'check'
      when s.kin = 2 and ((s.alike >= 0.5 and coalesce(s.yr, 0) <= 1) or coalesce(s.yr, 0) = 0) then 'check'
      else 'different' end,
    concat_ws(', ', case when s.same_nm then 'Same name' when s.alike >= s.nm then 'Nearly the same name' else 'Different names' end,
      case s.sr when true then 'same sire' when false then 'different sires' end, case s.dr when true then 'same dam' when false then 'different dams' end,
      case when s.yr = 0 then 'same foal year' when s.yr > 0 then 'foal years ' || s.yr || ' apart' end, case when s.sx then 'one is a mare and one is not' end,
      case when s.one_no then 'same ' || reg_a || ' number' when s.clash then 'two different ' || reg_a || ' numbers' when reg_a <> reg_b then 'registered with ' || reg_a || ' and ' || reg_b end)
  from s $f$;

create or replace function horsegpt_read.horse_registries() returns jsonb language plpgsql security definer set search_path to 'public', 'extensions', 'pg_temp' as $f$
declare v_new int; v_gone int; v_open int; v_two int;
begin
  drop table if exists pg_temp.hr_horse, pg_temp.hr_pair;
  create temp table hr_horse on commit drop as
  select h.slug, h.name_norm nm, replace(h.name_norm, ' ', '') sq, h.sire_name, h.dam_name, horsegpt_read.ent_norm(h.sire_name) sire, horsegpt_read.ent_norm(h.dam_name) dam, h.foal_year,
    case when lower(h.sex) in ('mare', 'filly', 'female') then true when h.sex is not null then false end mare, n.reg, n.no
  from horsegpt_read.ent_horse h
  left join lateral (select horsegpt_read.registry_of(b.reg_no, coalesce(b.breed, h.breed)) reg, horsegpt_read.registry_no(b.reg_no) no
    from barrel_db.horses b where b.horse_key in (select jsonb_array_elements_text(h.sources -> 'barrel')) and horsegpt_read.registry_no(b.reg_no) is not null order by b.results desc nulls last limit 1) n on true
  where h.name_norm is not null and (h.dam_name is not null or h.sire_name is not null or n.no is not null);
  delete from hr_horse where horsegpt_read.names_no_horse(nm);
  update hr_horse h set reg = null, no = null from (select reg, no from hr_horse where no is not null group by 1, 2 having count(*) > horsegpt_read.names_setting('horse_crowd')) f
    where f.reg = h.reg and f.no = h.no;
  update hr_horse h set sire = null from (select sire, sq from hr_horse where sire is not null group by 1, 2 having count(*) > horsegpt_read.names_setting('horse_crowd')) f where f.sire = h.sire and f.sq = h.sq;
  update hr_horse h set dam = null from (select dam, sq from hr_horse where dam is not null group by 1, 2 having count(*) > horsegpt_read.names_setting('horse_crowd')) f where f.dam = h.dam and f.sq = h.sq;
  create index on pg_temp.hr_horse (dam, sq); create index on pg_temp.hr_horse (sire, sq); create index on pg_temp.hr_horse (dam, sire); create index on pg_temp.hr_horse (reg, no);
  analyze pg_temp.hr_horse;
  -- only pages that share a parent and a name, both parents and a near name, or a number are compared
  create temp table hr_pair on commit drop as
  select x.a, x.b, c.verdict, c.why, x.two from (
    select p.a, p.b, ha.reg <> hb.reg two, ha, hb from (
      select a.slug a, b.slug b from hr_horse a join hr_horse b on a.dam = b.dam and a.sq = b.sq and a.slug < b.slug
      union select a.slug, b.slug from hr_horse a join hr_horse b on a.sire = b.sire and a.sq = b.sq and a.slug < b.slug
      union select a.slug, b.slug from hr_horse a join hr_horse b on a.dam = b.dam and a.sire = b.sire and a.slug < b.slug
        and (similarity(a.sq, b.sq) >= horsegpt_read.names_setting('horse_same_name') or (a.foal_year = b.foal_year and a.reg <> b.reg))
      union select a.slug, b.slug from hr_horse a join hr_horse b on a.reg = b.reg and a.no = b.no and a.slug < b.slug) p
    join hr_horse ha on ha.slug = p.a join hr_horse hb on hb.slug = p.b) x
  cross join lateral horsegpt_read.horse_compare((x.ha).nm, (x.ha).sire_name, (x.ha).dam_name, (x.ha).foal_year, (x.ha).mare, (x.ha).reg, (x.ha).no,
    (x.hb).nm, (x.hb).sire_name, (x.hb).dam_name, (x.hb).foal_year, (x.hb).mare, (x.hb).reg, (x.hb).no) c
  where c.verdict <> 'different' and not exists (select 1 from horsegpt_read.ent_placeholder z where z.is_on and (x.a = any (z.slugs) or x.b = any (z.slugs)));
  -- a pair this found before and no longer finds leaves the list, unless someone decided it
  delete from horsegpt_read.ent_maybe_same m using horsegpt_read.ent_horse_pair o where m.kind = 'horse' and m.status = 'open' and (m.slug_a, m.slug_b) = (o.slug_a, o.slug_b)
    and not exists (select 1 from hr_pair p where p.a = m.slug_a and p.b = m.slug_b);
  get diagnostics v_gone = row_count;
  delete from horsegpt_read.ent_horse_pair o where not exists (select 1 from horsegpt_read.ent_maybe_same m where m.kind = 'horse' and (m.slug_a, m.slug_b) = (o.slug_a, o.slug_b));
  insert into horsegpt_read.ent_horse_pair as o (slug_a, slug_b, two_registries)
  select p.a, p.b, coalesce(p.two, false) from hr_pair p where not exists (select 1 from horsegpt_read.ent_maybe_same m where m.kind = 'horse' and (m.slug_a, m.slug_b) = (p.a, p.b))
  on conflict (slug_a, slug_b) do update set two_registries = excluded.two_registries where o.two_registries <> excluded.two_registries;
  insert into horsegpt_read.ent_maybe_same as m (kind, slug_a, slug_b, reason, score)
  select 'horse', p.a, p.b, p.why, case p.verdict when 'same' then 0.97 else 0.60 end from hr_pair p join horsegpt_read.ent_horse_pair o on (o.slug_a, o.slug_b) = (p.a, p.b)
  on conflict (kind, slug_a, slug_b) do update set reason = excluded.reason, score = excluded.score
    where m.status = 'open' and (m.reason, m.score) is distinct from (excluded.reason, excluded.score);
  get diagnostics v_new = row_count;
  select count(*), count(*) filter (where two) into v_open, v_two from hr_pair;
  return jsonb_build_object('pairs', v_open, 'two_registries', v_two, 'added_or_changed', v_new, 'left_the_list', v_gone);
end $f$;
revoke all on function horsegpt_read.registry_no(text), horsegpt_read.registry_of(text, text), horsegpt_read.horse_registries(),
  horsegpt_read.horse_compare(text, text, text, int, boolean, text, text, text, text, text, int, boolean, text, text) from public, anon, authenticated;
select cron.schedule('horsegpt-horse-registries', '20 10 * * *', 'set statement_timeout = 0; select horsegpt_read.horse_registries()');
