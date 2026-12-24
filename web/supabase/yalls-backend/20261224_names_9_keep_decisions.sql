-- Name cleanup, part 9: a "same person" decision made by an admin counts every night, or the pair says why it can't.
-- Until now the nightly run only looked at pairs it had proof rows for, and a page could follow its strongest proof to another group and
-- leave the page an admin had put with it. Now: 1) every such decision gets a proof row; 2) groups are first worked out from the records
-- alone, then a decision puts the two whole groups together, so no proven join is ever broken by it; 3) if anyone in one group clashes
-- with anyone in the other (Jr and Sr, or a pair marked different) both groups stay as they were and the Admin list says so.
-- Also closes one reader's grant to everyone.
-- Added text sits between /*kd*/ and /*kd-end*/. Stops if a line isn't where we expect it. Undo: UNDO_20261224_names_9_keep_decisions.sql.
-- own_main: the main page this page has on the records alone, before any decision put groups together. File 11 parts groups along it.
alter table horsegpt_read.ent_join add column if not exists own_main text;
do $do$
declare r record; d text; n int;
begin
  for r in select * from (values
    ('horsegpt_read.names_prove()', '  update horsegpt_read.ent_pair_proof x set held_back = case', 1,
$t$/*kd*/  insert into horsegpt_read.ent_pair_proof (slug_a, slug_b)
  select m.slug_a, m.slug_b from horsegpt_read.ent_maybe_same m where m.kind = 'person' and m.status = 'same' on conflict (slug_a, slug_b) do nothing;
/*kd-end*/$t$),
    -- "proven" now means proven by the records; this turns the old line, where a decision counted as proof, into a comment
    ('horsegpt_read.names_prove()', 'when m.status = ''same'' then null', 1, '/*kd*/-- /*kd-end*/'),
    ('horsegpt_read.names_prove()', '  drop table np_h;', 1,
$t$/*kd*/  update horsegpt_read.ent_pair_proof x set held_back = null from horsegpt_read.ent_maybe_same m
  where m.kind = 'person' and m.status = 'same' and m.slug_a = x.slug_a and m.slug_b = x.slug_b;
/*kd-end*/$t$),
    ('horsegpt_read.names_join(uuid)', '  create index on nj_edge (a);', 1,
$t$/*kd*/  create temp table nj_same on commit drop as
  select m.slug_a, m.slug_b, m.reason, coalesce(x.horses, 0) horses, coalesce(x.checks, 0) checks from horsegpt_read.ent_maybe_same m
  left join horsegpt_read.ent_pair_proof x on x.slug_a = m.slug_a and x.slug_b = m.slug_b where m.kind = 'person' and m.status = 'same';
  create temp table nj_via (slug text, reason text) on commit drop;
/*kd-end*/$t$),
    ('horsegpt_read.names_join(uuid)', '  select count(*), count(*) filter (where not exists (select 1 from nj_plan p', 1,
$t$/*kd*/  create temp table nj_own on commit drop as select p.slug, p.main_slug own from nj_plan p;
  for mem in select s.* from nj_same s order by s.slug_a, s.slug_b loop -- two whole groups become one, or neither changes
    continue when not exists (select 1 from horsegpt_read.ent_person p where p.slug = mem.slug_a) or not exists (select 1 from horsegpt_read.ent_person p where p.slug = mem.slug_b);
    select array_agg(distinct w.main) into grp from (select coalesce((select p.main_slug from nj_plan p where p.slug = v.s), v.s) main
      from unnest(array[mem.slug_a, mem.slug_b]) v(s)) w;
    continue when array_length(grp, 1) < 2;
    continue when exists (
      select 1 from (select grp[1] s union select p.slug from nj_plan p where p.main_slug = grp[1]) x,
                    (select grp[2] s union select p.slug from nj_plan p where p.main_slug = grp[2]) y where horsegpt_read.names_clash(x.s, y.s));
    select p.slug into v_main from horsegpt_read.ent_person p
      left join nj_first f1 on f1.w = split_part(p.name_norm, ' ', 1) left join nj_first f2 on f2.w = regexp_replace(p.name_norm, '^.* ', '')
      where p.slug = any (grp)
      order by (p.name !~ ',' and coalesce(f1.n, 0) >= coalesce(f2.n, 0)) desc, p.results desc nulls last, length(p.name_norm), p.slug limit 1;
    -- the main page that gives way gets a row of its own; everyone else keeps the proof they came with
    insert into nj_plan select g, v_main, case g when mem.slug_a then mem.slug_b when mem.slug_b then mem.slug_a
        else coalesce((select min(p.hub_slug) from nj_plan p where p.main_slug = g), g) end,
      case when g in (mem.slug_a, mem.slug_b) then mem.horses else 0 end, case when g in (mem.slug_a, mem.slug_b) then mem.checks else 0 end
      from unnest(grp) g where g <> v_main;
    insert into nj_via select g, mem.reason from unnest(grp) g where g <> v_main;
    update nj_plan p set main_slug = v_main where p.main_slug = any (grp) and p.main_slug <> v_main;
  end loop;
/*kd-end*/$t$),
    ('horsegpt_read.names_join(uuid)', '''Proven through the same records'') reason,', 1,
$t$/*kd*/(select v.reason from nj_via v where v.slug = p.slug limit 1), /*kd-end*/$t$),
    ('horsegpt_read.names_join(uuid)', '  drop table nj_edge, nj_node, nj_first, nj_plan, nj_done, nj_new;', 1,
$t$/*kd*/  update horsegpt_read.ent_join j set own_main = coalesce(o.own, j.slug) from nj_plan p left join nj_own o on o.slug = p.slug
  where j.slug = p.slug and j.own_main is distinct from coalesce(o.own, j.slug);
  drop table nj_own;
  update horsegpt_read.ent_pair_proof x set held_back = 'Marked the same, but it clashes with another name on one of these pages'
  from nj_same s where x.slug_a = s.slug_a and x.slug_b = s.slug_b and horsegpt_read.names_main(s.slug_a) <> horsegpt_read.names_main(s.slug_b);
/*kd-end*/$t$),
    ('horsegpt_read.names_join(uuid)', 'drop table nj_edge,', 2, '/*kd*/drop table nj_same, nj_via; drop table if exists nj_own; /*kd-end*/')
  ) v(fn, anchor, times, added) loop
    d := pg_get_functiondef(r.fn::regprocedure);
    continue when position(r.added in d) > 0;
    n := (length(d) - length(replace(d, r.anchor, ''))) / length(r.anchor);
    if n <> r.times then raise exception '% changed; add the text by hand', r.fn; end if;
    execute replace(d, r.anchor, r.added || r.anchor);
  end loop;
end $do$;
revoke all on function public.horsegpt_entity_names(text, text) from public;
