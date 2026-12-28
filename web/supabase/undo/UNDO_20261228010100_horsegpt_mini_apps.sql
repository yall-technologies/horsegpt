-- Undo of 20261226080100_horsegpt_mini_apps.sql. Put the code back first: the screens call these functions.
-- What members wrote here goes with the tables; download it first if anyone used them.
-- Back to the check without member-made apps.
create or replace function horsegpt.app_choosable(p_app text, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.app_catalog a where a.app_key = p_app and a.in_store
                   and (a.audience = 'members' or horsegpt.is_admin()));
$$;
create or replace function horsegpt.member_page_apps(p_user uuid)
returns table (app_key text, name text, tagline text, icon text, tone text, home_path text)
language sql stable security definer set search_path = '' as $$
  select a.app_key, a.name, a.tagline, a.icon, a.tone, a.home_path
    from horsegpt.member_app_choices c join horsegpt.app_catalog a on a.app_key = c.app_key
   where c.user_id = p_user and c.on_page and a.in_store and a.audience = 'members' and horsegpt.is_member()
     and horsegpt.account_active(p_user) and not horsegpt.blocked_either(p_user) and not (select horsegpt.app_state() -> 'off') ? horsegpt.app_switch_key(a.app_key)
   order by a.sort_order;
$$;
delete from horsegpt.member_app_choices where app_key like 'mini-%';
drop function if exists horsegpt.mini_app_ai_turn();
drop function if exists horsegpt.admin_mini_app_set(uuid, text, integer, text);
drop function if exists horsegpt.admin_mini_app_decide(uuid, text, boolean, integer, text);
drop function if exists horsegpt.admin_mini_apps(text);
drop function if exists horsegpt.mini_app_needs_other(uuid);
drop function if exists horsegpt.mini_app_mark(horsegpt.mini_app_versions);
drop function if exists horsegpt.my_mini_app_data();
drop function if exists horsegpt.mini_app_manage(uuid, text);
drop function if exists horsegpt.mini_app_copy(uuid);
drop function if exists horsegpt.mini_app_entry_delete(uuid, uuid);
drop function if exists horsegpt.mini_app_entry_save(uuid, uuid, jsonb);
drop function if exists horsegpt.mini_app_list(text, text, integer);
drop function if exists horsegpt.mini_app_open(uuid, boolean);
drop function if exists horsegpt.mini_app_visible(uuid, uuid);
drop function if exists horsegpt.mini_app_version_for(uuid, uuid);
drop function if exists horsegpt.mini_app_send(uuid, boolean);
drop function if exists horsegpt.mini_app_release(uuid, integer);
drop function if exists horsegpt.mini_app_save(uuid, jsonb, jsonb, text);
drop function if exists horsegpt.mini_app_blocks_ok(jsonb);
drop function if exists horsegpt.mini_app_screens();
drop function if exists horsegpt.app_flag(text);
drop table if exists horsegpt.mini_app_entries;
drop table if exists horsegpt.mini_app_versions;
drop table if exists horsegpt.mini_apps;
drop function if exists horsegpt.mini_app_last_entry_gone();
drop function if exists horsegpt.mini_app_owner_gone();
delete from core.node_sources where home_table in ('mini_app_entries', 'mini_app_versions', 'mini_apps');
delete from horsegpt.setting_definitions where key in ('mini_apps_max', 'mini_app_blocks_max', 'mini_app_entries_max', 'mini_app_ai_per_day');
delete from horsegpt.system_settings where key in ('mini_apps_max', 'mini_app_blocks_max', 'mini_app_entries_max', 'mini_app_ai_per_day');
delete from horsegpt.feature_flags where key in ('mini_apps', 'mini_app_review', 'mini_app_ai');
delete from horsegpt.rule_facts where source = 'prompt' and rule_key = 'apps.build';
delete from horsegpt.prompts where key = 'apps.build';
