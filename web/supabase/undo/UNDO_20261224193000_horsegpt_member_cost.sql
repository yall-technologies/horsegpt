-- Undo of 20261224193000_horsegpt_member_cost.sql. Undo this branch's code first: the app calls this function.
-- Loses the three bill amounts typed in Admin settings.
drop function if exists horsegpt.admin_member_cost();
delete from horsegpt.setting_definitions where key in ('monthly_hosting_cost_usd', 'monthly_text_cost_usd', 'monthly_other_cost_usd');
delete from horsegpt.system_settings where key in ('monthly_hosting_cost_usd', 'monthly_text_cost_usd', 'monthly_other_cost_usd');
