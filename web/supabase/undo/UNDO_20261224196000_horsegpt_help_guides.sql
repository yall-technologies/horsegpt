-- Undo of 20261224196000_horsegpt_help_guides.sql. Guides staff changed or wrote themselves stay.
drop function if exists horsegpt.admin_save_guide(uuid, text, text, text, text, text, integer, boolean, text);
delete from horsegpt.help_articles where updated_by is null and slug in ('set-up-your-event', 'entries-and-draw', 'run-show-day', 'event-money-and-staff', 'start-your-barn-team', 'feed-board', 'barn-checklists', 'barn-billing', 'barn-waivers', 'invite-people', 'earn-from-invites');
