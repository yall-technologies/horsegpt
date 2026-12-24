-- Name cleanup, part 2: find pairs that may be one person, then look for proof. Proof is a shared horse or the same checks.
-- names_find()   name rules (the same rules as registry/20261216l_entity_maybe_same.sql, now run every night), plus result notes
-- names_checks() PRCA barrel checks against WPRA results: how married names are found, since the last names don't match
-- names_prove()  counts shared horses and checks for each pair and says why a pair is held back

create or replace function horsegpt_read.names_find() returns int language plpgsql security definer set search_path to '' as $f$
declare cnt int; t int := 0; mk text := horsegpt_read.names_words('name_marker'); biz text := '\m(' || horsegpt_read.names_words('business') || ')\M';
begin
  create temp table nf_p on commit drop as
  select d.slug, d.name, d.n, d.base, d.w,
    case when array_length(d.bw, 1) >= 2 then coalesce(nk.formal, d.bw[1]) || ' ' || d.bw[array_length(d.bw, 1)] end k
  from (select p.slug, p.name, p.name_norm n, horsegpt_read.ent_dupbase(p.name_norm) base, regexp_split_to_array(p.name_norm, ' ') w,
          regexp_split_to_array(horsegpt_read.ent_dupbase(p.name_norm), ' ') bw
        from horsegpt_read.ent_person p where p.name_norm ~ ' ' and not horsegpt_read.names_joint(p.name) and p.name_norm !~ biz) d
  left join horsegpt_read.ent_nick nk on nk.nick = d.bw[1];
  create index on nf_p (k); create index on nf_p (n);
  analyze nf_p;

  insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score)
  select 'person', least(a.slug, b.slug), greatest(a.slug, b.slug),
    case when a.n = b.n then 'Exact same name on two separate pages'
         when a.base = b.base then 'Same name once the middle initial, Jr/Sr or country tag is left out'
         when split_part(a.base, ' ', 1) <> split_part(b.base, ' ', 1) then 'Same last name; first name is a nickname of the other'
         else 'Same first and last name, different middle name' end,
    case when a.n = b.n then 0.9 when a.base = b.base then 0.8 else 0.6 end
  from nf_p a join nf_p b on a.k = b.k and a.slug < b.slug
  where a.k in (select k from nf_p where k is not null group by k having count(*) <= horsegpt_read.names_setting('names_key_group_max'))
  on conflict do nothing;
  get diagnostics cnt = row_count; t := t + cnt;

  -- "Last, First" and swapped two-word names; result notes stuck to a name
  create temp table nf_s on commit drop as
  select slug, n, w[2] || ' ' || w[1] sw, 'First and last name swapped (old "Last, First" rows)' reason, 0.5 score from nf_p where array_length(w, 1) = 2
  union all
  select slug, n, horsegpt_read.ent_norm(split_part(name, ',', 2) || ' ' || split_part(name, ',', 1)), 'First and last name swapped (old "Last, First" rows)', 0.5
  from nf_p where name ~ '^[^,]+,[^,]+$' and array_length(w, 1) > 2 and horsegpt_read.names_suffix(n) = ''
  union all
  select slug, n, horsegpt_read.ent_norm(regexp_replace(name, mk, '', 'gi')), 'Same name once a result note like (Q) or a place number is left out', 0.8
  from nf_p where name ~* mk;
  insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score)
  select distinct on (least(s.slug, t2.slug), greatest(s.slug, t2.slug)) 'person', least(s.slug, t2.slug), greatest(s.slug, t2.slug), s.reason, s.score
  from nf_s s join nf_p t2 on t2.n = s.sw
  where s.slug <> t2.slug and s.n <> t2.n and (select count(*) from nf_p x where x.n = s.sw) <= 3
  order by 2, 3, s.score desc
  on conflict do nothing;
  get diagnostics cnt = row_count; t := t + cnt;
  drop table nf_p, nf_s;
  return t;
end $f$;

create or replace function horsegpt_read.names_checks() returns int language plpgsql security definer set search_path to '' as $f$
declare cnt int; d0 int := horsegpt_read.names_setting('names_check_days_before'); d1 int := horsegpt_read.names_setting('names_check_days_after');
begin
  create temp table nc_src on commit drop as
  select k.key src, r.ref, min(p.slug) slug from horsegpt_read.ent_person p, jsonb_each(p.sources) k, jsonb_array_elements_text(k.value) r(ref)
  where k.key in ('barrel', 'prca') and jsonb_typeof(k.value) = 'array' group by 1, 2 having count(distinct p.slug) = 1;
  create index on nc_src (src, ref);
  create temp table nc_p on commit drop as
  select distinct s.slug, split_part(p.name_norm, ' ', 1) fn, ro.state, ro.start_date dt, h.money
  from prca_db.history_results h join prca_db.rodeos ro on ro.rodeo_id = h.rodeo_id
  join nc_src s on s.src = 'prca' and s.ref = regexp_replace(h.contestant_id, '\.0$', '')
  join horsegpt_read.ent_person p on p.slug = s.slug
  where h.event_code = 'GB' and h.money > 0 and ro.start_date is not null and ro.state is not null;
  create temp table nc_w on commit drop as
  select distinct s.slug, split_part(p.name_norm, ' ', 1) fn, r.state, horsegpt_read.d(r.event_date) dt, r.payout money
  from barrel_db.results r join nc_src s on s.src = 'barrel' and s.ref = r.rider_key join horsegpt_read.ent_person p on p.slug = s.slug
  where r.source_platform = 'wpra.com' and r.payout > 0 and horsegpt_read.d(r.event_date) is not null and r.state is not null;
  create index on nc_w (money, state, fn);
  analyze nc_p; analyze nc_w;
  create temp table nc_hit on commit drop as
  select least(a.slug, b.slug) slug_a, greatest(a.slug, b.slug) slug_b, count(distinct (b.dt, a.money))::int checks, array_agg(distinct extract(year from b.dt)::int) years
  from nc_p a join nc_w b on b.money = a.money and b.state = a.state and b.fn = a.fn and b.dt between a.dt - d0 and a.dt + d1 and b.slug <> a.slug
  group by 1, 2 having count(distinct (b.dt, a.money)) >= horsegpt_read.names_setting('names_suggest_checks');

  insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score)
  select 'person', h.slug_a, h.slug_b, 'Same first name and the same checks in PRCA and WPRA records (often a married name)', least(0.94, 0.5 + 0.05 * h.checks) from nc_hit h
  on conflict do nothing;
  get diagnostics cnt = row_count;
  insert into horsegpt_read.ent_pair_proof (slug_a, slug_b, checks, years) select h.slug_a, h.slug_b, h.checks, h.years from nc_hit h
  on conflict (slug_a, slug_b) do update set checks = excluded.checks, years = excluded.years, checked_at = now();
  drop table nc_src, nc_p, nc_w, nc_hit;
  return cnt;
end $f$;

create or replace function horsegpt_read.names_prove() returns int language plpgsql security definer set search_path to '' as $f$
declare cnt int; biz text := '\m(' || horsegpt_read.names_words('business') || ')\M'; nick text := '^(' || horsegpt_read.names_words('shared_nick') || ') ';
begin
  update horsegpt_read.ent_pair_proof set horses = 0, horse_names = null, proven = false, held_back = null;
  -- horses that can prove something: a real name of two words or more, tied to few enough people
  create temp table np_h on commit drop as
  select l.horse_slug, l.person_slug, min(h.name) name
  from horsegpt_read.ent_horse_person l join horsegpt_read.ent_horse h on h.slug = l.horse_slug and h.name_norm ~ ' '
  where l.horse_slug in (select x.horse_slug from horsegpt_read.ent_horse_person x group by 1
                         having count(distinct x.person_slug) <= horsegpt_read.names_setting('names_horse_people_max'))
    and not exists (select 1 from horsegpt_read.ent_placeholder ph where ph.is_on and ph.name_norm = h.name_norm)
  group by 1, 2;
  create index on np_h (person_slug, horse_slug);
  analyze np_h;
  insert into horsegpt_read.ent_pair_proof (slug_a, slug_b, horses, horse_names)
  select m.slug_a, m.slug_b, count(*)::int, (array_agg(a.name order by a.name))[1:5]
  from horsegpt_read.ent_maybe_same m join np_h a on a.person_slug = m.slug_a join np_h b on b.person_slug = m.slug_b and b.horse_slug = a.horse_slug
  where m.kind = 'person' group by 1, 2
  on conflict (slug_a, slug_b) do update set horses = excluded.horses, horse_names = excluded.horse_names, checked_at = now();

  update horsegpt_read.ent_pair_proof x set held_back = case
      when m.status = 'different' then 'Marked as different people'
      when m.status = 'same' then null
      when horsegpt_read.names_joint(pa.name) or horsegpt_read.names_joint(pb.name) or pa.name_norm || ' | ' || pb.name_norm ~ biz then 'A business or more than one person'
      when horsegpt_read.names_suffix(pa.name_norm) <> horsegpt_read.names_suffix(pb.name_norm) then 'Jr/Sr differs: may be parent and child'
      when x.checks >= horsegpt_read.names_setting('names_min_checks') then null
      when horsegpt_read.names_middle_clash(pa.name_norm, pb.name_norm) and m.reason not like 'First and last name swapped%' then 'Different middle names'
      when pa.state <> pb.state then 'Different home states'
      when split_part(pa.name_norm, ' ', 1) <> split_part(pb.name_norm, ' ', 1) and m.reason like '%nickname%'
           and (pa.name_norm ~ nick or pb.name_norm ~ nick) then 'A short name both men and women use'
      when x.horses = 0 then 'No shared horse and too few of the same checks' end
  from horsegpt_read.ent_maybe_same m, horsegpt_read.ent_person pa, horsegpt_read.ent_person pb
  where m.kind = 'person' and m.slug_a = x.slug_a and m.slug_b = x.slug_b and pa.slug = x.slug_a and pb.slug = x.slug_b;
  update horsegpt_read.ent_pair_proof x set proven = true
  from horsegpt_read.ent_maybe_same m
  where m.kind = 'person' and m.slug_a = x.slug_a and m.slug_b = x.slug_b and x.held_back is null
    and exists (select 1 from horsegpt_read.ent_person p where p.slug = x.slug_a) and exists (select 1 from horsegpt_read.ent_person p where p.slug = x.slug_b);
  get diagnostics cnt = row_count;
  drop table np_h;
  return cnt;
end $f$;
revoke all on function horsegpt_read.names_find(), horsegpt_read.names_checks(), horsegpt_read.names_prove() from public, anon, authenticated;
