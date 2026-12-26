-- Undo of 20261225116000_horsegpt_horse_cards_and_contacts.sql. Take the screens back first: they call these functions.
-- Shared cards stop opening. The phones and emails saved for people without an account are kept: their table stays, locked, and nothing is deleted from it.
drop function if exists horsegpt.horse_card_make(uuid, text, text[], uuid[], text, date);
drop function if exists horsegpt.horse_card_stop(uuid);
drop function if exists horsegpt.horse_card_open(text, boolean);
drop function if exists horsegpt.horse_viewed(uuid);
drop function if exists horsegpt.horse_followers(uuid);
drop function if exists horsegpt.horse_follower_remove(uuid, uuid);
drop function if exists horsegpt.horse_person_contacts(uuid);
drop function if exists horsegpt.horse_person_contact_save(uuid, text, text);
drop table if exists horsegpt.horse_cards;
drop function if exists horsegpt.horse_card_stands(uuid);
drop table if exists horsegpt.horse_views;
delete from core.graph_pathways where source_table = 'horse_cards';
delete from core.node_sources where home_table = 'horse_cards';
delete from horsegpt.setting_definitions where key in ('horse_cards_on', 'horse_cards_max', 'horse_card_days_first', 'horse_card_days_max', 'horse_card_lines', 'horse_views_days', 'horse_news_days');
delete from horsegpt.system_settings where key in ('horse_cards_on', 'horse_cards_max', 'horse_card_days_first', 'horse_card_days_max', 'horse_card_lines', 'horse_views_days', 'horse_news_days');
delete from core.graph_pathways where source_table in ('horse_views');
delete from core.node_sources where home_table in ('horse_views');
