-- Takes the plan commission lines out, with the invite screens' own functions and wording.
drop trigger if exists sale_events_commission on horsegpt.sale_events;
drop trigger if exists invoices_commission on horsegpt.invoices;
drop function if exists horsegpt.invite_set_label(uuid, text);
drop function if exists horsegpt.my_team_pages();
drop function if exists horsegpt.my_invite_program();
drop function if exists horsegpt.my_invite_earnings(integer);
drop function if exists horsegpt._plan_commission_on_net();
drop function if exists horsegpt._plan_commission_on_event();
drop function if exists horsegpt._plan_commission(uuid);
drop table if exists horsegpt.plan_affiliate_earnings;
delete from core.node_sources where home_table = 'plan_affiliate_earnings';
delete from horsegpt.setting_definitions where key in ('invite_disclosure', 'invite_posts');
delete from horsegpt.system_settings where key in ('invite_disclosure', 'invite_posts');
