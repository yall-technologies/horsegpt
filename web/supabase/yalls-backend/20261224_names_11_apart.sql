-- Name cleanup, part 11: taking a decision back undoes that decision and nothing else.
-- Until now "different" (or Undo) on a page that only an admin had put there marked the page different from everyone in the group, so names
-- it was proven with left it too, and stayed away. Now: when two pages are together only through an admin's decision, the group comes apart
-- there and each side keeps its own proven names. Two pages held together by the records come apart as before.
-- Added text sits between /*ap*/ and /*ap-end*/. Stops if a line isn't where we expect it. Undo: UNDO_20261224_names_11_apart.sql.

-- One group as the records alone would have it: every page with its own main page (see own_main in file 9).
create or replace function horsegpt_read.names_own(p_main text) returns table(slug text, own text) language sql stable set search_path to '' as $f$
  select p_main, p_main union all
  select j.slug, coalesce(j.own_main, case when j.changed_by = 'nightly' then j.main_slug else j.slug end)
  from horsegpt_read.ent_join j where j.main_slug = p_main and j.status = 'joined' $f$;

-- The groups reached from p_from by admins' decisions, without stepping on p_not. The decision about p_a and p_b themselves doesn't count.
create or replace function horsegpt_read.names_reach(p_main text, p_from text, p_not text, p_a text, p_b text) returns text[]
language sql stable set search_path to '' as $f$
  with recursive o as materialized (select * from horsegpt_read.names_own(p_main)),
  link as (
    select x.own a, y.own b from horsegpt_read.ent_maybe_same m join o x on x.slug = m.slug_a join o y on y.slug = m.slug_b
    where m.kind = 'person' and m.status = 'same' and x.own <> y.own and (m.slug_a, m.slug_b) <> (least(p_a, p_b), greatest(p_a, p_b))),
  both_ways as (select a, b from link union select b, a from link),
  r as (select p_from g union select w.b from r join both_ways w on w.a = r.g where w.b <> p_not)
  select array_agg(r.g) from r $f$;

-- Parts two pages that only an admin's decision holds together. False, and nothing changes, when the records hold them together.
create or replace function horsegpt_read.names_apart(p_a text, p_b text, p_actor text, p_note text) returns boolean
language plpgsql security definer set search_path to '' as $f$
declare v_old text := horsegpt_read.names_main(p_a); v_new text; own_a text; own_b text; side text[]; pages text[];
begin
  if v_old is distinct from horsegpt_read.names_main(p_b) or p_a = p_b then return false; end if;
  perform 1 from horsegpt_read.ent_join j where j.main_slug = v_old and j.status = 'joined' for update;
  select o.own into own_a from horsegpt_read.names_own(v_old) o where o.slug = p_a;
  select o.own into own_b from horsegpt_read.names_own(v_old) o where o.slug = p_b;
  if own_a = own_b then return false; end if;
  -- the side that leaves is the one without the main page; its own main page takes over there
  v_new := own_a;
  side := horsegpt_read.names_reach(v_old, own_a, own_b, p_a, p_b);
  if v_old = any (side) then v_new := own_b; side := horsegpt_read.names_reach(v_old, own_b, own_a, p_a, p_b); end if;
  if v_old = any (side) then v_new := case when own_a = v_old then own_b else own_a end; side := array[v_new]; end if;
  select array_agg(o.slug) into pages from horsegpt_read.names_own(v_old) o where o.own = any (side);
  with was as (select j.* from horsegpt_read.ent_join j where j.slug = any (pages) and j.status = 'joined'),
  now_is as (
    update horsegpt_read.ent_join j set status = case when j.slug = v_new then 'undone' else 'joined' end,
      main_slug = case when j.slug = v_new then j.main_slug else v_new end, changed_by = p_actor, changed_at = now(),
      own_main = coalesce(j.own_main, case when j.changed_by = 'nightly' then j.main_slug else j.slug end)
    where j.slug = any (pages) and j.status = 'joined' returning j.*)
  insert into horsegpt_read.ent_join_log (action, slug, main_slug, actor, before, after, note)
    select case when n.slug = v_new then 'undone' else 'joined' end, n.slug, n.main_slug, p_actor, to_jsonb(w), to_jsonb(n), p_note
    from now_is n join was w on w.slug = n.slug;
  return true;
end $f$;
revoke all on function horsegpt_read.names_own(text), horsegpt_read.names_reach(text, text, text, text, text),
  horsegpt_read.names_apart(text, text, text, text) from public, anon, authenticated;

do $do$
declare r record; d text; n int;
begin
  for r in select * from (values
    ('horsegpt_read.names_undo(text,text,text)', '  for k in select j.main_slug s union',
$t$/*ap*/  if horsegpt_read.names_apart(p_slug, j.main_slug, p_actor, p_note) then
    insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score, status, decided_by, decided_at, note)
      values ('person', least(p_slug, j.main_slug), greatest(p_slug, j.main_slug), j.reason, 0.5, 'different', p_actor, now(), p_note)
    on conflict (kind, slug_a, slug_b) do update set status = 'different', decided_by = excluded.decided_by, decided_at = now(), note = excluded.note;
    return true;
  end if;
/*ap-end*/$t$),
    ('public.horsegpt_entity_maybe_same_decide(text,text,text,text,text,text,text)', '  if p_kind = ''person'' and p_status <> ''same'' and horsegpt_read.names_main(a)',
$t$/*ap*/  if p_kind = 'person' and p_status <> 'same' then perform horsegpt_read.names_apart(a, b, p_actor, p_note); end if;
/*ap-end*/$t$)
  ) v(fn, anchor, added) loop
    d := pg_get_functiondef(r.fn::regprocedure);
    continue when position(r.added in d) > 0;
    n := (length(d) - length(replace(d, r.anchor, ''))) / length(r.anchor);
    if n <> 1 then raise exception '% changed; add the text by hand', r.fn; end if;
    execute replace(d, r.anchor, r.added || r.anchor);
  end loop;
end $do$;
