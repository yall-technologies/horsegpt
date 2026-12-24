-- Name cleanup, part 8: the admin side. The review list shows the proof and what the AI thinks, every join can be undone, and a decision now
-- counts: "same" joins, "different" takes a join back and is remembered. All need the admin key; the site also checks the member is an admin.

create or replace function public.horsegpt_entity_pairs(p_key text, p_kind text, p_status text, p_limit integer default 50, p_offset integer default 0)
returns table(kind text, slug_a text, name_a text, results_a integer, money_a numeric, slug_b text, name_b text, results_b integer, money_b numeric,
  reason text, score numeric, status text, decided_by text, decided_at timestamptz, horses integer, checks integer, horse_names text[], held_back text,
  ai_says text, ai_why text, total bigint)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select m.kind, m.slug_a, coalesce(pa.name, ha.name), coalesce(pa.results, ha.results), coalesce(pa.money, ha.money),
    m.slug_b, coalesce(pb.name, hb.name), coalesce(pb.results, hb.results), coalesce(pb.money, hb.money),
    m.reason, m.score, m.status, m.decided_by, m.decided_at, coalesce(x.horses, 0), coalesce(x.checks, 0), x.horse_names, x.held_back, m.ai_says, m.ai_why, count(*) over ()
  from horsegpt_read.ent_maybe_same m
  left join horsegpt_read.ent_pair_proof x on m.kind = 'person' and x.slug_a = m.slug_a and x.slug_b = m.slug_b
  left join horsegpt_read.ent_join ja on m.kind = 'person' and ja.slug = m.slug_a and ja.status = 'joined'
  left join horsegpt_read.ent_join jb on m.kind = 'person' and jb.slug = m.slug_b and jb.status = 'joined'
  left join horsegpt_read.ent_person pa on m.kind = 'person' and pa.slug = m.slug_a
  left join horsegpt_read.ent_person pb on m.kind = 'person' and pb.slug = m.slug_b
  left join horsegpt_read.ent_horse ha on m.kind = 'horse' and ha.slug = m.slug_a
  left join horsegpt_read.ent_horse hb on m.kind = 'horse' and hb.slug = m.slug_b
  where (p_kind is null or m.kind = p_kind) and m.status = coalesce(p_status, 'open')
    and (m.status <> 'open' or m.kind = 'horse' or coalesce(ja.main_slug, m.slug_a) <> coalesce(jb.main_slug, m.slug_b))
  order by coalesce(x.checks, 0) + coalesce(x.horses, 0) desc, m.score desc, coalesce(pa.results, ha.results, 0) + coalesce(pb.results, hb.results, 0) desc, m.slug_a, m.slug_b
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end $f$;

create or replace function public.horsegpt_entity_joins(p_key text, p_q text default null, p_limit integer default 50, p_offset integer default 0)
returns table(slug text, name text, main_slug text, main_name text, reason text, horses integer, checks integer, changed_by text, changed_at timestamptz, total bigint)
language plpgsql stable security definer set search_path to '' as $f$
declare q text := horsegpt_read.ent_norm(p_q);
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select j.slug, j.name, j.main_slug, horsegpt_read.names_show(m.name), j.reason, j.horses, j.checks, j.changed_by, j.changed_at, count(*) over ()
  from horsegpt_read.ent_join j join horsegpt_read.ent_person m on m.slug = j.main_slug
  where j.status = 'joined' and (q is null or m.name_norm like '%' || q || '%' or horsegpt_read.ent_norm(j.name) like '%' || q || '%')
  order by j.changed_at desc, m.results desc, j.slug
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end $f$;

create or replace function public.horsegpt_entity_join_undo(p_key text, p_slug text, p_actor text, p_note text default null)
returns boolean language plpgsql security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return horsegpt_read.names_undo(p_slug, p_actor, p_note);
end $f$;

create or replace function public.horsegpt_entity_pair_ai(p_key text, p_a text, p_b text, p_says text, p_why text)
returns boolean language plpgsql security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  -- the AI only leaves a note: status, proof and joins are never touched here
  update horsegpt_read.ent_maybe_same m set ai_says = p_says, ai_why = left(p_why, 600), ai_at = now()
  where m.kind = 'person' and m.slug_a = least(p_a, p_b) and m.slug_b = greatest(p_a, p_b);
  return found;
end $f$;

create or replace function public.horsegpt_entity_maybe_same_decide(p_key text, p_kind text, p_a text, p_b text, p_status text, p_actor text, p_note text default null)
returns boolean language plpgsql security definer set search_path to '' as $f$
declare a text := least(p_a, p_b); b text := greatest(p_a, p_b); v_main text; v_copy text; r horsegpt_read.ent_maybe_same;
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_status not in ('open', 'same', 'different') then raise exception 'status must be open, same or different'; end if;
  if p_kind = 'person' and p_status <> 'same' and horsegpt_read.names_main(a) = horsegpt_read.names_main(b) then
    perform horsegpt_read.names_undo(case when horsegpt_read.names_main(a) = a then b else a end, p_actor, p_note);
  end if;
  update horsegpt_read.ent_maybe_same m
  set status = p_status, decided_by = case when p_status = 'open' then null else p_actor end,
      decided_at = case when p_status = 'open' then null else now() end, note = p_note
  where m.kind = p_kind and m.slug_a = a and m.slug_b = b returning m.* into r;
  if not found then return false; end if;
  -- two pages in no group join right away; bigger groups are worked out by the nightly run, which checks every member against the others
  if p_kind = 'person' and p_status = 'same' and not exists (select 1 from horsegpt_read.ent_join j where j.status = 'joined' and (j.slug in (a, b) or j.main_slug in (a, b))) then
    select p.slug into v_main from horsegpt_read.ent_person p where p.slug in (a, b) order by p.name !~ ',' desc, p.results desc nulls last, p.slug limit 1;
    v_copy := case when v_main = a then b else a end;
    insert into horsegpt_read.ent_join as j (slug, name, main_slug, hub_slug, reason, changed_by)
      select p.slug, p.name, v_main, v_main, r.reason, p_actor from horsegpt_read.ent_person p where p.slug = v_copy
    on conflict (slug) do update set main_slug = excluded.main_slug, hub_slug = excluded.hub_slug, reason = excluded.reason, status = 'joined',
      changed_by = excluded.changed_by, changed_at = now();
    insert into horsegpt_read.ent_join_log (action, slug, main_slug, actor, after, note)
      select 'joined', j.slug, j.main_slug, p_actor, to_jsonb(j), p_note from horsegpt_read.ent_join j where j.slug = v_copy;
  end if;
  return true;
end $f$;
revoke all on function public.horsegpt_entity_pairs(text, text, text, integer, integer), public.horsegpt_entity_joins(text, text, integer, integer),
  public.horsegpt_entity_join_undo(text, text, text, text), public.horsegpt_entity_pair_ai(text, text, text, text, text) from public;
grant execute on function public.horsegpt_entity_pairs(text, text, text, integer, integer), public.horsegpt_entity_joins(text, text, integer, integer),
  public.horsegpt_entity_join_undo(text, text, text, text), public.horsegpt_entity_pair_ai(text, text, text, text, text) to anon, authenticated, service_role;
