-- Undo of 20261226080000_horsegpt_app_catalog.sql. Put the code back first: the screens call these functions.
-- Members' pins, hidden apps and page picks go with their table; the older code keeps pins on each phone.
drop function if exists horsegpt.admin_apps_order(text[], text);
drop function if exists horsegpt.admin_app_save(text, jsonb, text);
drop function if exists horsegpt.admin_app_list();
drop function if exists horsegpt.member_page_apps(uuid);
drop function if exists horsegpt.app_opened(text);
drop function if exists horsegpt.app_choice_set(text, boolean, boolean);
drop function if exists horsegpt.app_pins_save(text[]);
drop function if exists horsegpt.app_list();
drop function if exists horsegpt.app_choosable(text, uuid);
drop function if exists horsegpt.app_stays_on(text);
drop function if exists horsegpt.app_switch_key(text);
drop table if exists horsegpt.member_app_choices;
drop table if exists horsegpt.app_catalog;
delete from core.node_sources where home_table in ('app_catalog', 'member_app_choices');
delete from horsegpt.setting_definitions where key in ('app_pins_max', 'app_recent_max');
delete from horsegpt.system_settings where key in ('app_pins_max', 'app_recent_max');
delete from horsegpt.rule_facts where source = 'switch' and rule_key in ('app_safety', 'app_plans_billing', 'app_app_store');
-- Only the switches this file added.
delete from horsegpt.feature_flags where key in (
  'app_corral', 'app_clubs', 'app_horsepages', 'app_academy', 'app_crm', 'app_business_studio', 'app_yallsify', 'app_stablebook',
  'app_papertrail', 'app_vetvault', 'app_barnboss', 'app_stallionrow', 'app_daysheet', 'app_haulroute', 'app_ranchsky', 'app_herdbook',
  'app_acrebook', 'app_hayfield', 'app_homestead', 'app_barnpets', 'app_safehaven', 'app_ranchwatch', 'app_barnkit', 'app_brandbook',
  'app_showoffice', 'app_runclock', 'app_ridelog', 'app_posttime', 'app_rideout', 'app_prodesk', 'app_safety', 'app_knowledge_vaults',
  'app_proactive_ai', 'app_open_ag', 'app_ingestion');
