-- Undo 20261219110400 (Corral W14). Removes link_cards (previews are re-read on demand) and its three settings.
begin;
drop table if exists horsegpt.link_cards;
delete from horsegpt.system_settings where key in ('social_link_card_days', 'social_link_wait_seconds', 'social_link_cards_per_post');
commit;
