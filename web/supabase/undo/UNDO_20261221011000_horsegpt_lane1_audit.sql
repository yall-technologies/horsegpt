-- Undo only the Corral visibility column added by the audit migration.
-- Claim, bridge, broadcast, and emit grants stay as the later security migrations left them.
alter table horsegpt.corral_posts drop column if exists visibility;
