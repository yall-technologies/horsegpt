-- Name cleanup, part 9: a "same person" decision made by an admin counts every night, or the pair says why it can't.
-- Until now the nightly run only looked at pairs it had proof rows for, and a page could follow its strongest proof to another group and
-- leave the page an admin had put with it. Now: 1) every such decision gets a proof row; 2) the page an admin marked the same comes along
-- into the group, with the names proven with either of the two; 3) if it clashes with a name already there (Jr and Sr, or a pair marked
-- different) it stays apart and the Admin list says so. Also closes one reader's grant to everyone.
-- Added text sits between /*kd*/ and /*kd-end*/. Stops if a line isn't where we expect it. Undo: UNDO_20261224_names_9_keep_decisions.sql.
do $do$
declare r record; d text; n int;
begin
  for r in select * from (values
    ('horsegpt_read.names_prove()', '  update horsegpt_read.ent_pair_proof x set held_back = case', 1,
$t$/*kd*/  insert into horsegpt_read.ent_pair_proof (slug_a, slug_b)
  select m.slug_a, m.slug_b from horsegpt_read.ent_maybe_same m where m.kind = 'person' and m.status = 'same' on conflict (slug_a, slug_b) do nothing;
/*kd-end*/$t$),
    ('horsegpt_read.names_join(uuid)', '  create temp table nj_done (slug text primary key) on commit drop;', 1,
$t$/*kd*/  create temp table nj_same on commit drop as
  select m.slug_a, m.slug_b, m.reason from horsegpt_read.ent_maybe_same m where m.kind = 'person' and m.status = 'same';
/*kd-end*/$t$),
    ('horsegpt_read.names_join(uuid)', '    if array_length(grp, 1) < 2 then continue; end if;', 1,
$t$/*kd*/    loop -- one more name at a time, each checked against everyone already here
      select c.slug into mem from (
          select case when s.slug_a = any (grp) then s.slug_b else s.slug_a end slug from nj_same s where (s.slug_a = any (grp)) <> (s.slug_b = any (grp))
          union select e.b from nj_edge e where e.b <> all (grp) and e.a in (
            select unnest(array[s.slug_a, s.slug_b]) from nj_same s where s.slug_a = any (grp) and s.slug_b = any (grp))) c
        join horsegpt_read.ent_person p on p.slug = c.slug
        where not exists (select 1 from nj_done x where x.slug = c.slug)
          and not exists (select 1 from unnest(grp) g where horsegpt_read.names_clash(g, c.slug))
        order by p.results desc nulls last, c.slug limit 1;
      exit when not found;
      grp := grp || mem.slug;
    end loop;
/*kd-end*/$t$),
    ('horsegpt_read.names_join(uuid)', '''Proven through the same records'') reason,', 1,
$t$/*kd*/(select s.reason from nj_same s where p.slug in (s.slug_a, s.slug_b) order by s.reason limit 1), /*kd-end*/$t$),
    ('horsegpt_read.names_join(uuid)', '  drop table nj_edge, nj_node, nj_first, nj_plan, nj_done, nj_new;', 1,
$t$/*kd*/  update horsegpt_read.ent_pair_proof x set held_back = 'Marked the same, but it clashes with another name on one of these pages'
  from nj_same s where x.slug_a = s.slug_a and x.slug_b = s.slug_b and horsegpt_read.names_main(s.slug_a) <> horsegpt_read.names_main(s.slug_b);
/*kd-end*/$t$),
    ('horsegpt_read.names_join(uuid)', 'drop table nj_edge,', 2, '/*kd*/drop table nj_same; /*kd-end*/')
  ) v(fn, anchor, times, added) loop
    d := pg_get_functiondef(r.fn::regprocedure);
    continue when position(r.added in d) > 0;
    n := (length(d) - length(replace(d, r.anchor, ''))) / length(r.anchor);
    if n <> r.times then raise exception '% changed; add the text by hand', r.fn; end if;
    execute replace(d, r.anchor, r.added || r.anchor);
  end loop;
end $do$;
revoke all on function public.horsegpt_entity_names(text, text) from public;
