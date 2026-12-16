-- Undo 20261217305000. Recurring bills / budgets / kit ticks saved since then are lost from the account (the app
-- then falls back to the browser). Copied arena rows stay in arena_layouts unless removed by hand.
alter table horsegpt.member_settings
  drop constraint if exists member_settings_recurring_bills_shape,
  drop constraint if exists member_settings_budgets_shape,
  drop constraint if exists member_settings_first_aid_kit_shape,
  drop column if exists recurring_bills,
  drop column if exists budgets,
  drop column if exists first_aid_kit;
comment on table horsegpt.arena_designs is null;
