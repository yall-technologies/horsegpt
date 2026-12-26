-- Undo of 20261226000400_horsegpt_money_people.sql. Put the older web version back first. Expenses already written stay.
delete from core.node_sources where home_table in ('money_shares', 'money_crew', 'money_work', 'money_claims', 'money_assets');
delete from horsegpt.calendar_events where source_table = 'stablecover_policies';
drop trigger if exists expenses_crew_pay on horsegpt.expenses;
drop function if exists horsegpt.money_crew_cost_guard();
drop function if exists horsegpt.money_policy_drop(uuid);
drop function if exists horsegpt.money_policy_save(uuid, jsonb);
drop function if exists horsegpt.money_crew_clock(uuid, text);
drop function if exists horsegpt.money_crew_unpay(uuid);
drop function if exists horsegpt.money_crew_pay(uuid, date, date, text, bigint);
drop function if exists horsegpt.money_share_mark(uuid, text);
drop function if exists horsegpt.money_shares_list();
drop function if exists horsegpt.money_share_out(uuid);
drop index if exists horsegpt.money_bills_policy_idx;
alter table horsegpt.money_bills drop constraint if exists money_bills_policy_fk;
drop table if exists horsegpt.money_assets;
drop table if exists horsegpt.money_claims;
drop table if exists horsegpt.money_work;
delete from horsegpt.crewpay_runs where crew_id is not null;
drop policy if exists crewpay_runs_books on horsegpt.crewpay_runs;
alter table horsegpt.crewpay_runs drop column if exists crew_id, drop column if exists barn_id, drop column if exists paid_on, drop column if exists paid_how, drop column if exists expense_id;
drop table if exists horsegpt.money_crew;
drop function if exists horsegpt.money_on_team(uuid, uuid);
drop table if exists horsegpt.money_shares;
drop policy if exists stablecover_policies_books on horsegpt.stablecover_policies;
alter table horsegpt.stablecover_policies drop column if exists barn_id, drop column if exists kind, drop column if exists company, drop column if exists policy_no, drop column if exists agent, drop column if exists claim_phone,
  drop column if exists covers_cents, drop column if exists deductible_cents, drop column if exists premium_cents, drop column if exists starts_on, drop column if exists ends_on, drop column if exists notes, drop column if exists updated_at;
