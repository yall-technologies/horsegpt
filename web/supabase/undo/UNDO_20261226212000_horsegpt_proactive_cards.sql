-- Takes the cards' functions, settings and added columns out. Cards made since are removed; older ones stay.
drop function if exists horsegpt.proactive_mute(text, boolean);
drop function if exists horsegpt.proactive_kinds();
drop function if exists horsegpt.proactive_act(uuid, text);
drop function if exists horsegpt.proactive_cards();
drop function if exists horsegpt.proactive_refresh();
drop function if exists horsegpt._proactive_found(uuid);
delete from horsegpt.proactive_nudges where dedupe_key is not null;
drop index if exists horsegpt.proactive_nudges_once;
alter table horsegpt.proactive_nudges drop column if exists dedupe_key, drop column if exists subject, drop column if exists facts, drop column if exists due_on,
  drop column if exists ask, drop column if exists snooze_until, drop column if exists closed_as, drop column if exists closed_at;
alter table horsegpt.proactive_opt_in drop column if exists muted_kinds, drop column if exists looked_at;
delete from horsegpt.proactive_triggers where slug in ('coggins_for_show', 'show_plan', 'program_due', 'missing_facts');
delete from horsegpt.feature_flags where key = 'proactive_cards';
delete from horsegpt.setting_definitions where key like 'proactive\_%';
delete from horsegpt.system_settings where key like 'proactive\_%';
