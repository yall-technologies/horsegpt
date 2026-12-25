-- Undo of 20261224_records_15_class_rules.sql. Before the undo of records_14. No result row was changed.
begin;
drop function public.horsegpt_class_rules(text, text, text);
drop function records.read_class_rules(), records.money_said(text), records.class_key(text, text);
drop table records.class_rules, records.class_rule_words, records.rule_kinds;
commit;
