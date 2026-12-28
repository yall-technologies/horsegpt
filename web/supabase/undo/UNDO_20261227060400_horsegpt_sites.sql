-- Undo of 20261227060400_horsegpt_sites.sql.
drop trigger if exists site_page_moved on horsegpt.profiles;
drop function if exists horsegpt.site_page_moved();
drop policy if exists yallsify_sites_desk on horsegpt.yallsify_sites;
drop policy if exists yallsify_sites_open on horsegpt.yallsify_sites;
drop function if exists horsegpt.site_row_open(uuid, uuid);
delete from core.node_sources where home_table in ('site_leads', 'site_news', 'site_visits');
drop table if exists horsegpt.site_visits cascade;
drop table if exists horsegpt.site_news cascade;
drop table if exists horsegpt.site_leads cascade;
-- The code scan goes back to opening the member page.
create or replace function horsegpt.kit_scan(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_to text;
begin
  update horsegpt.studio_promo_kits k set scans = k.scans + 1, last_scan_at = now() where k.code = lower(p_code)
  returning (select '/profiles/' || p.slug from horsegpt.profiles p where p.id = k.business_id) into v_to;
  return v_to;
end $$;
-- A question on a website goes back to being kept with no notice.
CREATE OR REPLACE FUNCTION horsegpt.yallsify_ask(p_site uuid, p_question text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  if not horsegpt.is_member() then
    raise exception 'HG_SIGNED_OUT: sign in to ask' using errcode = '42501';
  end if;
  if not exists (select 1 from horsegpt.yallsify_sites s
                  where s.id = p_site and (s.published or s.owner_id = (select auth.uid()))
                    and not horsegpt.blocked_either(s.owner_id)) then
    raise exception 'HG_NOT_FOUND: site' using errcode = '22023';
  end if;
  insert into horsegpt.yallsify_questions (site_id, asker_id, question)
  values (p_site, (select auth.uid()), btrim(p_question))
  returning id into v_id;
  return v_id;
end $function$;
drop function if exists horsegpt.site_questions(uuid);
drop function if exists horsegpt.site_board(uuid);
drop function if exists horsegpt.site_lead_set(uuid, text);
drop function if exists horsegpt.site_lead_add(text, jsonb, text);
drop function if exists horsegpt.site_visit(text, text);
drop function if exists horsegpt.site_public(text);
drop function if exists horsegpt.site_news_save(uuid, uuid, text, text, boolean, boolean);
drop function if exists horsegpt.site_import_take(uuid);
drop function if exists horsegpt.site_for_domain(text);
drop function if exists horsegpt.site_domain_ok(uuid, text);
drop function if exists horsegpt.site_domain_ask(uuid, text);
drop function if exists horsegpt.site_drop(uuid);
drop function if exists horsegpt.site_publish(uuid, boolean);
drop function if exists horsegpt.site_save(uuid, uuid, jsonb);
alter table horsegpt.yallsify_sites drop column if exists page_id;
alter table horsegpt.yallsify_sites drop column if exists tagline;
alter table horsegpt.yallsify_sites drop column if exists look;
alter table horsegpt.yallsify_sites drop column if exists blocks;
alter table horsegpt.yallsify_sites drop column if exists phone;
alter table horsegpt.yallsify_sites drop column if exists email;
alter table horsegpt.yallsify_sites drop column if exists address;
alter table horsegpt.yallsify_sites drop column if exists hours;
alter table horsegpt.yallsify_sites drop column if exists shows;
alter table horsegpt.yallsify_sites drop column if exists contact_form;
alter table horsegpt.yallsify_sites drop column if exists domain;
alter table horsegpt.yallsify_sites drop column if exists domain_key;
alter table horsegpt.yallsify_sites drop column if exists domain_ok_at;
alter table horsegpt.yallsify_sites drop column if exists import_day;
alter table horsegpt.yallsify_sites drop column if exists import_count;
alter table horsegpt.yallsify_sites drop column if exists hidden_at;
alter table horsegpt.yallsify_sites drop column if exists updated_at;
delete from horsegpt.setting_definitions where app_id = 'yallsify' and key in ('sites_max', 'site_blocks_max', 'site_news_max', 'site_leads_visitor_day', 'site_leads_site_day', 'site_items_shown', 'site_imports_day');
delete from horsegpt.system_settings where key in ('sites_max', 'site_blocks_max', 'site_news_max', 'site_leads_visitor_day', 'site_leads_site_day', 'site_items_shown', 'site_imports_day');
delete from horsegpt.feature_flags where key in ('public_sites', 'site_import', 'site_domains');
