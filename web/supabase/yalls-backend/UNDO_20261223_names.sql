-- Undo the name cleanup (20261223_names_1 .. _8). Puts every changed function back to the text saved at apply time, then removes the added
-- layer. No source row and no ent_person / ent_horse row was ever changed, so nothing else needs restoring.
-- Pairs people decided on stay decided (ent_maybe_same). Undecided pairs with the two reasons only this cleanup writes are removed; its other
-- undecided name pairs share a reason with older rows, so they stay as harmless suggestions (the backup holds the list from before).
begin;
select cron.unschedule('horsegpt-names') where exists (select 1 from cron.job where jobname = 'horsegpt-names');
do $do$
declare r record;
begin
  if (select count(*) from horsegpt_read.ent_fn_before) < 13 then raise exception 'saved functions are missing; stopping'; end if;
  drop function public.horsegpt_results_for(text, text, text, text, integer, integer);
  for r in select b.def from horsegpt_read.ent_fn_before b loop execute r.def; end loop;
end $do$;
revoke all on function public.horsegpt_results_for(text, text, text, text, integer) from public, authenticated;
grant execute on function public.horsegpt_results_for(text, text, text, text, integer) to anon, service_role;
drop function public.horsegpt_entity_names(text, text), public.horsegpt_event_details(text, text, text), public.horsegpt_events_at(text, text, text, integer, integer),
  public.horsegpt_entity_pairs(text, text, text, integer, integer), public.horsegpt_entity_joins(text, text, integer, integer),
  public.horsegpt_entity_join_undo(text, text, text, text), public.horsegpt_entity_pair_ai(text, text, text, text, text);
delete from horsegpt_read.ent_maybe_same m where m.status = 'open'
  and (m.reason like 'Same first name and the same checks%' or m.reason like 'Same name once a result note%');
drop function horsegpt_read.names_run(), horsegpt_read.names_events(), horsegpt_read.names_event_rows(text), horsegpt_read.names_wpra(),
  horsegpt_read.names_find(), horsegpt_read.names_checks(), horsegpt_read.names_prove(),
  horsegpt_read.names_join(uuid), horsegpt_read.names_split(), horsegpt_read.names_placeholders(), horsegpt_read.names_undo(text, text, text),
  horsegpt_read.names_clash(text, text), horsegpt_read.names_no_horse(text), horsegpt_read.names_main(text), horsegpt_read.names_group(text),
  horsegpt_read.names_event_ref(text, text), horsegpt_read.names_show(text), horsegpt_read.names_joint(text), horsegpt_read.names_words(text),
  horsegpt_read.names_setting(text), horsegpt_read.names_suffix(text), horsegpt_read.names_middle_clash(text, text), horsegpt_read.names_middle(text);
drop table horsegpt_read.ent_join, horsegpt_read.ent_join_log, horsegpt_read.ent_pair_proof, horsegpt_read.ent_part, horsegpt_read.ent_placeholder,
  horsegpt_read.ent_event, horsegpt_read.ent_wpra_class, raw.wpra_events, horsegpt_read.ent_word, horsegpt_read.ent_fn_before;
alter table horsegpt_read.ent_maybe_same drop column ai_says, drop column ai_why, drop column ai_at;
delete from pipeline.load_runs where source_slug = 'wpra_events';
delete from pipeline.sources where slug = 'wpra_events';
delete from pipeline.settings where key like 'names\_%';
commit;
