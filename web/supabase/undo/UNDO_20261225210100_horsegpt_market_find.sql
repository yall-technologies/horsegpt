-- Undo of 20261225210100_horsegpt_market_find.sql. Put the older web version back first. What members saved in the new tables goes with them.
drop trigger if exists listings_price_note on horsegpt.listings;
drop trigger if exists zz_guard_minor on horsegpt.listings;
drop policy if exists listing_saves_note on horsegpt.listing_saves;
delete from core.node_sources where home_table in ('listing_groups', 'listing_price_changes', 'listing_private', 'listing_questions', 'listing_reports', 'market_notices', 'market_wants');
CREATE OR REPLACE FUNCTION horsegpt.can_view_listing(p_listing uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from horsegpt.listings l
    where l.id = p_listing and horsegpt.is_member() and horsegpt.test_row_visible(l.seller_id) and (
      l.seller_id = (select auth.uid())
      or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id))
      or horsegpt.is_admin()
      or (l.status = 'active' and l.expires_at > now() and horsegpt.account_active(l.seller_id)
          and not horsegpt.blocked_either(l.seller_id))));
$function$;
CREATE OR REPLACE FUNCTION horsegpt.guard_listing()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_svc boolean := coalesce(current_setting('horsegpt.allow_listing_system', true), 'off') = 'on'
                         or (select auth.uid()) is null;
begin
  if tg_op = 'INSERT' then
    if not v_svc and (new.featured_until is not null or new.views <> 0) then
      raise exception 'HG_LISTING_LOCKED: featured date and views are set by HorseGPT only' using errcode = '42501';
    end if;
    if not v_svc and not horsegpt.is_admin() and (select count(*) from horsegpt.listings l
         where l.seller_id = new.seller_id and l.created_at > now() - interval '1 day') >= horsegpt.new_ads_per_day() then
      raise exception 'HG_RATE_LIMIT: % new ads a day; try again tomorrow', horsegpt.new_ads_per_day() using errcode = '54000';
    end if;
    new.expires_at := now() + interval '60 days';
  else
    if not v_svc and (new.featured_until is distinct from old.featured_until or new.views is distinct from old.views) then
      raise exception 'HG_LISTING_LOCKED: featured date and views are set by HorseGPT only' using errcode = '42501';
    end if;
    if new.seller_id is distinct from old.seller_id then
      raise exception 'HG_LISTING_LOCKED: an ad cannot move to another member' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
    -- (re)activating starts a fresh 60 days
    if new.status = 'active' and old.status <> 'active' and not v_svc then
      new.expires_at := now() + interval '60 days';
    end if;
  end if;
  if exists (select 1 from jsonb_array_elements(new.photos) e
             where jsonb_typeof(e) <> 'object' or coalesce(e ->> 'path', '') not like new.seller_id::text || '/%'
                or char_length(e ->> 'path') > 300 or char_length(coalesce(e ->> 'alt', '')) > 200) then
    raise exception 'HG_LISTING_PHOTO: upload photos to your own folder first' using errcode = '22023';
  end if;
  if new.status = 'active' and (char_length(btrim(new.title)) < 3 or new.kind is null
       or (jsonb_array_length(new.photos) = 0 and new.kind not in ('tack', 'property'))) then
    raise exception 'HG_LISTING_INCOMPLETE: add a title and at least one photo before the ad goes live' using errcode = '22023';
  end if;
  if new.price_mode = 'free' then new.price_cents := null; end if;
  return new;
end $function$;
drop table if exists horsegpt.listing_groups, horsegpt.listing_price_changes, horsegpt.listing_private, horsegpt.listing_questions, horsegpt.listing_reports, horsegpt.market_notices, horsegpt.market_wants cascade;
drop function if exists
  horsegpt.ad_up_days(),
  horsegpt.guard_listing_minor(),
  horsegpt.is_my_child(uuid),
  horsegpt.listing_groups_set(uuid,uuid[]),
  horsegpt.listing_open_to(uuid,uuid),
  horsegpt.listing_parent_answer(uuid,boolean),
  horsegpt.listing_private_save(uuid,jsonb),
  horsegpt.listing_question_answer(uuid,text),
  horsegpt.listing_question_ask(uuid,text),
  horsegpt.listing_question_drop(uuid),
  horsegpt.listing_questions_list(uuid),
  horsegpt.listing_report(uuid,text,text),
  horsegpt.listing_report_decide(uuid,boolean,text),
  horsegpt.listing_reports_open(),
  horsegpt.listing_section(text,jsonb),
  horsegpt.listing_touch(uuid,text),
  horsegpt.market_ad_fits(horsegpt.listings,jsonb,uuid),
  horsegpt.market_alerts_run(),
  horsegpt.market_find(jsonb),
  horsegpt.market_miles(double precision,double precision,double precision,double precision),
  horsegpt.market_num(text),
  horsegpt.market_tell_parents(uuid,text,text,uuid),
  horsegpt.market_usual_price(text,jsonb,text,text,integer),
  horsegpt.note_price_change(),
  horsegpt.want_answer(uuid,uuid,text),
  horsegpt.want_close(uuid,boolean),
  horsegpt.want_save(uuid,jsonb),
  horsegpt.wants_find(jsonb) cascade;
drop index if exists horsegpt.listings_live_idx;
drop index if exists horsegpt.listings_nudge_idx;
drop index if exists horsegpt.listings_sold_idx;
alter table horsegpt.listing_alerts drop column if exists how_often, drop column if exists last_sent_at;
alter table horsegpt.listing_saves drop column if exists note;
alter table horsegpt.listings drop column if exists audience, drop column if exists bumped_at, drop column if exists checked_at, drop column if exists drop_from_cents, drop column if exists dropped_at, drop column if exists hidden_at, drop column if exists hide_sold_price, drop column if exists lat, drop column if exists live_at, drop column if exists lng, drop column if exists nudged_at, drop column if exists parent_ok, drop column if exists sold_at, drop column if exists sold_cents;
