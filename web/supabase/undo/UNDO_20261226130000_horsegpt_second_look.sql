-- Undo for 20261226130000_horsegpt_second_look.sql. What staff hid stays hidden; the second-look history goes.
drop function horsegpt.admin_second_look_decide(uuid, text, text), horsegpt.admin_second_looks(), horsegpt.second_look_ask(text, uuid, text), horsegpt.my_hidden_items();
drop trigger report_actions_tell_owner on horsegpt.report_actions;
drop function horsegpt.tell_hidden_owner();
drop function horsegpt.reported_words(text);
drop table horsegpt.hidden_items;
delete from core.node_sources where home_table = 'hidden_items';
delete from horsegpt.setting_definitions where key in ('report_answer_hours', 'second_look_hours', 'hidden_items_rows', 'second_looks_rows');
delete from horsegpt.system_settings where key in ('report_answer_hours', 'second_look_hours', 'hidden_items_rows', 'second_looks_rows');
delete from horsegpt.feature_flags where key = 'second_look';
