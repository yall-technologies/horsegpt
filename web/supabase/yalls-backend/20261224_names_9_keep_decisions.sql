-- Name cleanup, part 9: a "same person" decision made by an admin lasts. Until now the nightly run only looked at pairs it had proof rows for,
-- so a pair an admin joined by hand, with no shared horse or checks, was taken back the same night. Now every such decision gets a proof row.
-- One line added to names_prove(). Stops if the line isn't where we expect it. Also closes one reader's grant to everyone.
-- Undo: UNDO_20261224_names_9_keep_decisions.sql.
do $do$
declare d text := pg_get_functiondef('horsegpt_read.names_prove()'::regprocedure);
  a text := '  update horsegpt_read.ent_pair_proof x set held_back = case';
  line text := $l$  insert into horsegpt_read.ent_pair_proof (slug_a, slug_b)
  select m.slug_a, m.slug_b from horsegpt_read.ent_maybe_same m where m.kind = 'person' and m.status = 'same' on conflict (slug_a, slug_b) do nothing; -- keep decisions
$l$;
begin
  if position('-- keep decisions' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'names_prove() changed; add the line by hand'; end if;
  execute replace(d, a, line || a);
end $do$;
revoke all on function public.horsegpt_entity_names(text, text) from public;
