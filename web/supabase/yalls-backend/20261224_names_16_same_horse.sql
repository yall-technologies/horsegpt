-- "Is this the same horse?" for the horses file 14 kept apart without proof. The riders named answer first, then Admin.
-- "No" from either rider settles it. "Yes" joins the pages that night once the other horse's rider agrees too, or Admin does: a join moves
-- results and money onto a page, so one person's word isn't enough. Admin can take either answer back in Same names.
-- Only names split into a few horses are asked about; nobody can say whether 300 barn horses are one.

set local statement_timeout = 0;  -- the split it runs at the end takes minutes on the live size
create table if not exists horsegpt_read.ent_same_answer (
  slug_a text not null, slug_b text not null, person_slug text not null, answer text not null check (answer in ('same', 'different')),
  actor text not null, answered_at timestamptz not null default now(), row_uuid uuid not null default gen_random_uuid() unique,
  primary key (slug_a, slug_b, person_slug), check (slug_a < slug_b));
comment on table horsegpt_read.ent_same_answer is 'What a rider on HorseGPT answered about two horses that share a name. Kept when Admin decides otherwise.';
alter table horsegpt_read.ent_same_answer enable row level security;
revoke all on horsegpt_read.ent_same_answer from public, anon, authenticated;
insert into pipeline.settings (key, value, note) values
  ('names_horse_ask_max', 3, 'names: ask "is this the same horse?" when a shared name was split into this many horses or fewer'),
  ('names_horse_ask_pct', 77, 'names: how often two such horses are one, in 100. Measured Dec 24, 2026 on runs that carry registration numbers'),
  ('names_horse_ask_hours', 72, 'names: hours the riders have to answer before the pair shows on the Admin list')
on conflict (key) do nothing;

-- who rides this horse, under any joined spelling
create or replace function horsegpt_read.names_rides(p_slug text, p_people text[]) returns text language sql stable set search_path to '' as $f$
  select min(horsegpt_read.names_main(x.person_slug)) from horsegpt_read.ent_horse_part x where x.main_slug = p_slug
    and horsegpt_read.names_main(x.person_slug) in (select horsegpt_read.names_main(p) from unnest(p_people) p) $f$;

-- the pairs to ask about, from tonight's split. Decided pairs are never touched; open pairs whose horses changed are dropped.
create or replace function horsegpt_read.names_horse_pairs() returns integer language plpgsql security definer set search_path to '' as $f$
declare n int; v_max numeric := horsegpt_read.names_setting('names_horse_ask_max');
begin
  drop table if exists pg_temp.nh_pair;
  create temp table nh_pair on commit drop as
  with h as (select distinct x.horse_key, x.main_slug from horsegpt_read.ent_horse_part x),
  few as (select horse_key from h group by 1 having count(*) between 2 and v_max)
  select a.main_slug a, b.main_slug b from h a join h b on b.horse_key = a.horse_key and b.main_slug > a.main_slug where a.horse_key in (select horse_key from few);
  delete from horsegpt_read.ent_maybe_same m where m.kind = 'horse' and m.status = 'open' and m.reason = 'Same barn name, different riders'
    and not exists (select 1 from nh_pair p where p.a = m.slug_a and p.b = m.slug_b);
  insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score)
  select 'horse', p.a, p.b, 'Same barn name, different riders', horsegpt_read.names_setting('names_horse_ask_pct') / 100 from nh_pair p
  on conflict (kind, slug_a, slug_b) do nothing;
  select count(*) into n from nh_pair;
  return n;
end $f$;

-- the questions waiting for one member: p_people are the rider pages that member has claimed
create or replace function public.horsegpt_entity_same_queue(p_key text, p_people text[], p_limit integer default 20)
returns table(mine text, other text, name text, my_results integer, other_results integer, other_riders text, first_year integer, last_year integer, score numeric)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select q.me, q.ot, h.name, h.results, o.results,
    (select string_agg(z.nm, ' and ' order by z.nm) from (select distinct horsegpt_read.names_show(p.name) nm from horsegpt_read.ent_horse_part x
       join horsegpt_read.ent_person p on p.slug = horsegpt_read.names_main(x.person_slug) where x.main_slug = q.ot order by 1 limit 3) z),
    o.first_year, o.last_year, q.sc
  from (select distinct on (m.slug_a, m.slug_b) r.main_slug me, case when m.slug_a = r.main_slug then m.slug_b else m.slug_a end ot, m.score sc
        from (select distinct x.main_slug, horsegpt_read.names_main(x.person_slug) who from horsegpt_read.ent_horse_part x
              where x.person_slug in (select g from unnest(p_people) u, unnest(horsegpt_read.names_group(u)) g)) r
        join horsegpt_read.ent_maybe_same m on m.kind = 'horse' and m.status = 'open' and r.main_slug in (m.slug_a, m.slug_b)
        where not exists (select 1 from horsegpt_read.ent_same_answer s where s.slug_a = m.slug_a and s.slug_b = m.slug_b and s.person_slug = r.who)
        order by m.slug_a, m.slug_b, r.main_slug) q
  join horsegpt_read.ent_horse h on h.slug = q.me join horsegpt_read.ent_horse o on o.slug = q.ot
  where exists (select 1 from horsegpt_read.ent_horse_part x where x.main_slug = q.ot)
  order by h.results desc, q.me, q.ot limit least(greatest(coalesce(p_limit, 20), 1), 100);
end $f$;

-- one rider's answer. Returns different | same | waiting (a yes that needs the other rider or Admin) | closed (already settled)
create or replace function public.horsegpt_entity_same_answer(p_key text, p_people text[], p_mine text, p_other text, p_answer text, p_actor text)
returns text language plpgsql security definer set search_path to '' as $f$
declare a text := least(p_mine, p_other); b text := greatest(p_mine, p_other); who text := horsegpt_read.names_rides(p_mine, p_people); v_out text := 'waiting';
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_answer is null or p_answer not in ('same', 'different') then raise exception 'answer must be same or different' using errcode = '22023'; end if;
  if who is null then raise exception 'NOT_YOUR_HORSE' using errcode = '42501'; end if;
  perform 1 from horsegpt_read.ent_maybe_same m where m.kind = 'horse' and m.slug_a = a and m.slug_b = b and m.status = 'open' for update;
  if not found then return 'closed'; end if;
  insert into horsegpt_read.ent_same_answer as s (slug_a, slug_b, person_slug, answer, actor) values (a, b, who, p_answer, p_actor)
  on conflict (slug_a, slug_b, person_slug) do update set answer = excluded.answer, actor = excluded.actor, answered_at = now();
  if p_answer = 'different' then v_out := 'different';
  elsif exists (select 1 from horsegpt_read.ent_same_answer s where s.slug_a = a and s.slug_b = b and s.answer = 'same' and s.actor <> p_actor
      and horsegpt_read.names_rides(p_other, array[s.person_slug]) is not null) then v_out := 'same'; end if;
  if v_out <> 'waiting' then
    update horsegpt_read.ent_maybe_same m set status = v_out, decided_by = 'riders', decided_at = now() where m.kind = 'horse' and m.slug_a = a and m.slug_b = b;
  end if;
  return v_out;
end $f$;
revoke all on function horsegpt_read.names_rides(text, text[]), horsegpt_read.names_horse_pairs() from public, anon, authenticated;
revoke all on function public.horsegpt_entity_same_queue(text, text[], integer), public.horsegpt_entity_same_answer(text, text[], text, text, text, text) from public;
grant execute on function public.horsegpt_entity_same_queue(text, text[], integer), public.horsegpt_entity_same_answer(text, text[], text, text, text, text) to anon, service_role;

do $do$
declare sp text := 'horsegpt_read.names_horses()'; pr text := 'public.horsegpt_entity_pairs(text,text,text,integer,integer)';
begin
  -- the nightly split keeps horses together that people said are one, through any chain of yeses
  perform horsegpt_read.names_edit(sp, 'create index on pg_temp.nh_part (horse_key, rider_key);', $t$drop table if exists pg_temp.nh_same;
  create temp table nh_same on commit drop as
  select x.horse_key, x.rider_key r1, y.rider_key r2 from horsegpt_read.ent_maybe_same m
    join horsegpt_read.ent_horse_part x on x.slug in (m.slug_a, m.slug_b)
    join horsegpt_read.ent_horse_part y on y.slug in (m.slug_a, m.slug_b) and y.slug <> x.slug and y.horse_key = x.horse_key
    where m.kind = 'horse' and m.status = 'same';
  loop
    update nh_part p set main_rider = e.m from (
      select x.horse_key, x.main_rider old, min(y.main_rider) m from nh_same s join nh_part x on x.horse_key = s.horse_key and x.rider_key = s.r1
        join nh_part y on y.horse_key = s.horse_key and y.rider_key = s.r2 group by 1, 2) e
    where p.horse_key = e.horse_key and p.main_rider = e.old and e.m < p.main_rider;
    exit when not found;
  end loop;
  create index on pg_temp.nh_part (horse_key, rider_key);$t$);
  perform horsegpt_read.names_edit(sp, 'return (select jsonb_build_object(''names'', count(distinct x.horse_key),',
    'perform horsegpt_read.names_horse_pairs();' || E'\n  return (select jsonb_build_object(''names'', count(distinct x.horse_key),');
  -- Admin's list: riders first, and what they said
  perform horsegpt_read.names_edit(pr, 'and (m.status <> ''open'' or m.kind = ''horse'' or', 'and (m.status <> ''open'' or m.kind <> ''horse'' or m.reason <> ''Same barn name, different riders'''
    || E'\n      or m.created_at < now() - make_interval(hours => horsegpt_read.names_setting(''names_horse_ask_hours'')::int))\n    and (m.status <> ''open'' or m.kind = ''horse'' or');
  perform horsegpt_read.names_edit(pr, 'x.horse_names, x.held_back,', 'x.horse_names, coalesce(x.held_back, (select string_agg(horsegpt_read.names_show(p.name) || case s.answer when ''same'' then '' says it is the same horse'' else '' says it is not'' end, ''. '' order by s.answered_at)'
    || E'\n      from horsegpt_read.ent_same_answer s join horsegpt_read.ent_person p on p.slug = s.person_slug where m.kind = ''horse'' and s.slug_a = m.slug_a and s.slug_b = m.slug_b)),');
end $do$;
select horsegpt_read.names_horses();
