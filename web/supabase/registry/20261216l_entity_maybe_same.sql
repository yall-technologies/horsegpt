-- HorseGPT: "possibly the same person / horse" pairs + review queue (yalls-backend, 2026-12-16).
-- Kinnon rule: NEVER auto-merge duplicate rider IDs. This only lists pairs for a person to review; nothing is merged or hidden.
-- Rules (people), on name_norm:
--   * exact same name on two separate pages (different sources) score 0.9
--   key = first word (nickname -> formal: bob -> robert ...) + last word, after dropping country tags "(USA)",
--         suffixes (jr, sr, ii, iii, iv) and single-letter middle initials.
--   * same name once initials / suffix / country are dropped  (Rylee George ~ Rylee A George)      score 0.8
--   * same after a nickname swap                               (Bob Baffert ~ Robert A. Baffert)  score 0.6
--   * same first + last, different full middle name            (Robert Allen Baffert ~ Robert Baffert) score 0.6
--   * first and last swapped (old "Last, First" breeder rows)  ("Kinsel Hailey" ~ Hailey Kinsel)  score 0.5
--   Key groups bigger than 8 names are skipped (very common names: too many strangers).
-- Rules (horses): same name once a trailing country tag is dropped (Frankel (GB) ~ Frankel), sires do not disagree. score 0.7
-- Rerun is safe: decided pairs keep their status; only new pairs are added.
-- UNDO: drop function public.horsegpt_entity_maybe_same(text,text,text);
--       drop function public.horsegpt_entity_maybe_same_queue(text,text,text,int,int);
--       drop function public.horsegpt_entity_maybe_same_decide(text,text,text,text,text,text,text);
--       drop function horsegpt_read.ent_dupbase(text); drop table horsegpt_read.ent_nick;
--       drop table horsegpt_read.ent_maybe_same;
set statement_timeout = 0;
begin;

create table if not exists horsegpt_read.ent_maybe_same (
  kind text not null check (kind in ('person','horse')),
  slug_a text not null, slug_b text not null,
  reason text not null, score numeric(3,2) not null,
  status text not null default 'open' check (status in ('open','same','different')),
  decided_by text, decided_at timestamptz, note text,
  created_at timestamptz not null default now(),
  primary key (kind, slug_a, slug_b), check (slug_a < slug_b));
create index if not exists ent_maybe_same_b on horsegpt_read.ent_maybe_same (kind, slug_b);
create index if not exists ent_maybe_same_status on horsegpt_read.ent_maybe_same (status, score desc);
alter table horsegpt_read.ent_maybe_same enable row level security;
revoke all on horsegpt_read.ent_maybe_same from anon, authenticated;

-- name without country tag, suffix, single-letter initials
create or replace function horsegpt_read.ent_dupbase(n text) returns text language sql immutable parallel safe as $$
  select nullif(btrim(regexp_replace(regexp_replace(regexp_replace(' '||coalesce(n,'')||' ',
    ' (usa|us|can|aus|nz|bra|brz|ita|mex|gb|ire|fr|ger|arg|chi|jpn|saf) $', ' '),
    ' (jr|sr|ii|iii|iv) ', ' ', 'g'),
    ' ([a-z] )+', ' ', 'g')),'') $$;

-- nickname -> formal first name
create table if not exists horsegpt_read.ent_nick (nick text primary key, formal text not null);
insert into horsegpt_read.ent_nick values ('bob','robert'),('bobby','robert'),('rob','robert'),('bill','william'),('billy','william'),('will','william'),
  ('jim','james'),('jimmy','james'),('mike','michael'),('tom','thomas'),('tommy','thomas'),('dick','richard'),('rick','richard'),('ricky','richard'),
  ('dave','david'),('steve','steven'),('stephen','steven'),('joe','joseph'),('joey','joseph'),('dan','daniel'),('danny','daniel'),('chris','christopher'),
  ('matt','matthew'),('tony','anthony'),('andy','andrew'),('drew','andrew'),('ed','edward'),('eddie','edward'),('ted','edward'),('jeff','jeffrey'),
  ('greg','gregory'),('ron','ronald'),('ronnie','ronald'),('don','donald'),('donnie','donald'),('larry','lawrence'),('jerry','gerald'),('ken','kenneth'),
  ('kenny','kenneth'),('charlie','charles'),('chuck','charles'),('pat','patrick'),('nick','nicholas'),('sam','samuel'),('ben','benjamin'),
  ('kate','katherine'),('katie','katherine'),('kathy','katherine'),('liz','elizabeth'),('beth','elizabeth'),('betty','elizabeth'),('sue','susan'),
  ('jenny','jennifer'),('jen','jennifer'),('becky','rebecca'),('patty','patricia'),('trish','patricia'),('cindy','cynthia'),('mandy','amanda'),
  ('terri','teresa'),('terry','teresa'),('peggy','margaret'),('maggie','margaret'),('kim','kimberly'),('debbie','deborah'),('deb','deborah'),
  ('vicki','victoria'),('vickie','victoria'),('sandy','sandra'),('jackie','jacqueline'),('tina','christina')
on conflict do nothing;
revoke all on horsegpt_read.ent_nick from anon, authenticated;

create temp table d_p0 as
select slug, name, name_norm n, horsegpt_read.ent_dupbase(name_norm) base, regexp_split_to_array(name_norm, ' ') w
from horsegpt_read.ent_person where name_norm ~ ' ';
create temp table d_p as
select d.slug, d.name, d.n, d.base, d.w,
  case when array_length(bw,1) >= 2 then coalesce(nk.formal, bw[1]) || ' ' || bw[array_length(bw,1)] end k
from (select *, regexp_split_to_array(base, ' ') bw from d_p0) d
left join horsegpt_read.ent_nick nk on nk.nick = d.bw[1];
create index on d_p (k);
create temp table d_big as select k from d_p where k is not null group by k having count(*) > 8;

insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score)
select 'person', least(a.slug,b.slug), greatest(a.slug,b.slug),
  case when a.n = b.n then 'Exact same name on two separate pages'
       when a.base = b.base then 'Same name once the middle initial, Jr/Sr or country tag is left out'
       when split_part(a.base,' ',1) <> split_part(b.base,' ',1) then 'Same last name; first name is a nickname of the other'
       else 'Same first and last name, different middle name' end,
  case when a.n = b.n then 0.9 when a.base = b.base then 0.8 else 0.6 end
from d_p a join d_p b on a.k = b.k and a.slug < b.slug
where a.k is not null and not exists (select 1 from d_big g where g.k = a.k)
on conflict do nothing;

-- first and last swapped (two-word names only)
create temp table d_sw as select slug, n, w[2] || ' ' || w[1] sw from d_p where array_length(w,1) = 2;
create index on d_sw (sw);
create temp table d_two as select slug, n from d_p where array_length(w,1) = 2;
create index on d_two (n);
insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score)
select 'person', least(s.slug,t.slug), greatest(s.slug,t.slug), 'First and last name swapped (old "Last, First" rows)', 0.5
from d_sw s join d_two t on t.n = s.sw
where s.slug <> t.slug and s.n <> t.n
  and (select count(*) from d_two x where x.n = s.sw) <= 3
on conflict do nothing;

-- horses: trailing country tag
create temp table d_h as
select slug, name_norm n, sire_name,
  regexp_replace(name_norm, ' (usa|us|can|aus|nz|bra|brz|arg|chi|gb|ire|fr|ger|ita|jpn|saf)$', '') base
from horsegpt_read.ent_horse;
create temp table d_hc as select * from d_h where n <> base;
create index on d_h (n);
insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score)
select 'horse', least(c.slug,h.slug), greatest(c.slug,h.slug), 'Same name once the country tag is left out', 0.7
from d_hc c join d_h h on h.n = c.base
where (c.sire_name is null or h.sire_name is null or horsegpt_read.ent_norm(c.sire_name) = horsegpt_read.ent_norm(h.sire_name))
on conflict do nothing;

-- person / horse page: "possibly the same" links (open or confirmed same; never 'different')
create or replace function public.horsegpt_entity_maybe_same(p_key text, p_kind text, p_slug text)
returns table(slug text, name text, reason text, score numeric, status text, results int, money numeric)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_kind = 'person' then
    return query
    select p.slug, p.name, m.reason, m.score, m.status, p.results, p.money
    from horsegpt_read.ent_maybe_same m
    join horsegpt_read.ent_person p on p.slug = case when m.slug_a = p_slug then m.slug_b else m.slug_a end
    where m.kind = 'person' and (m.slug_a = p_slug or m.slug_b = p_slug) and m.status <> 'different'
    order by m.status = 'same' desc, m.score desc, p.results desc limit 12;
  else
    return query
    select h.slug, h.name, m.reason, m.score, m.status, h.results, h.money
    from horsegpt_read.ent_maybe_same m
    join horsegpt_read.ent_horse h on h.slug = case when m.slug_a = p_slug then m.slug_b else m.slug_a end
    where m.kind = 'horse' and (m.slug_a = p_slug or m.slug_b = p_slug) and m.status <> 'different'
    order by m.status = 'same' desc, m.score desc, h.results desc limit 12;
  end if;
end $f$;
revoke all on function public.horsegpt_entity_maybe_same(text,text,text) from public;
grant execute on function public.horsegpt_entity_maybe_same(text,text,text) to anon, authenticated;

-- admin review queue (admin key only)
create or replace function public.horsegpt_entity_maybe_same_queue(p_key text, p_kind text, p_status text, p_limit int default 50, p_offset int default 0)
returns table(kind text, slug_a text, name_a text, results_a int, money_a numeric, slug_b text, name_b text, results_b int, money_b numeric,
  reason text, score numeric, status text, decided_by text, decided_at timestamptz, total bigint)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select m.kind, m.slug_a, coalesce(pa.name, ha.name), coalesce(pa.results, ha.results), coalesce(pa.money, ha.money),
    m.slug_b, coalesce(pb.name, hb.name), coalesce(pb.results, hb.results), coalesce(pb.money, hb.money),
    m.reason, m.score, m.status, m.decided_by, m.decided_at, count(*) over ()
  from horsegpt_read.ent_maybe_same m
  left join horsegpt_read.ent_person pa on m.kind = 'person' and pa.slug = m.slug_a
  left join horsegpt_read.ent_person pb on m.kind = 'person' and pb.slug = m.slug_b
  left join horsegpt_read.ent_horse ha on m.kind = 'horse' and ha.slug = m.slug_a
  left join horsegpt_read.ent_horse hb on m.kind = 'horse' and hb.slug = m.slug_b
  where (p_kind is null or m.kind = p_kind) and m.status = coalesce(p_status, 'open')
  order by m.score desc, coalesce(pa.results, ha.results, 0) + coalesce(pb.results, hb.results, 0) desc, m.slug_a, m.slug_b
  limit least(greatest(coalesce(p_limit,50),1),200) offset greatest(coalesce(p_offset,0),0);
end $f$;
revoke all on function public.horsegpt_entity_maybe_same_queue(text,text,text,int,int) from public;
grant execute on function public.horsegpt_entity_maybe_same_queue(text,text,text,int,int) to anon, authenticated;

-- admin decision: same / different / open again. Records who and when. Does NOT merge pages.
create or replace function public.horsegpt_entity_maybe_same_decide(p_key text, p_kind text, p_a text, p_b text, p_status text, p_actor text, p_note text default null)
returns boolean
language plpgsql volatile security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_status not in ('open','same','different') then raise exception 'status must be open, same or different'; end if;
  update horsegpt_read.ent_maybe_same
  set status = p_status, decided_by = case when p_status = 'open' then null else p_actor end,
      decided_at = case when p_status = 'open' then null else now() end, note = p_note
  where kind = p_kind and slug_a = least(p_a,p_b) and slug_b = greatest(p_a,p_b);
  return found;
end $f$;
revoke all on function public.horsegpt_entity_maybe_same_decide(text,text,text,text,text,text,text) from public;
grant execute on function public.horsegpt_entity_maybe_same_decide(text,text,text,text,text,text,text) to anon, authenticated;

select kind, reason, count(*) from horsegpt_read.ent_maybe_same group by 1,2 order by 1,3 desc;
select 'skipped_big_groups' what, count(*) from d_big;
commit;
