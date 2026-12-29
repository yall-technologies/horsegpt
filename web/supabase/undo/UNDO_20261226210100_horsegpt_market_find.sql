-- Undo of 20261226210100_horsegpt_market_find.sql. Put the older web version back first. What members saved in the new tables goes with them.
drop trigger if exists listings_price_note on horsegpt.listings;
drop trigger if exists zz_guard_minor on horsegpt.listings;
drop policy if exists listing_inquiries_quiet on horsegpt.listing_inquiries;
drop policy if exists listing_saves_note on horsegpt.listing_saves;
delete from core.node_sources where home_table in ('listing_groups', 'listing_price_changes', 'listing_private', 'listing_questions', 'market_notices', 'market_wants');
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
CREATE OR REPLACE FUNCTION horsegpt.listing_shared_records(p_listing uuid)
 RETURNS TABLE(section text, id uuid, kind text, title text, on_date date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with l as (
    select li.animal_id from horsegpt.listings li
    where li.id = p_listing and li.share_records and li.animal_id is not null and horsegpt.is_member()
      and (li.status = 'active' and li.expires_at > now() or li.seller_id = (select auth.uid()))
  )
  (select 'health'::text, c.id, c.kind, coalesce(c.title, c.kind), c.occurred_on
     from horsegpt.care_records c join l on l.animal_id = c.animal_id
    where c.area_code in ('health', 'vaccines', 'farrier', 'dental', 'breeding') and not horsegpt.health_kept(c.animal_id, c.area_code, c.kind, c.only_me)
    order by c.occurred_on desc nulls last limit 200)
  union all
  (select 'file'::text, u.id, coalesce(u.kind_detected, u.kind_hint), coalesce(u.title, u.file_name, 'File'), u.created_at::date
     from horsegpt.uploads u join l on l.animal_id = u.animal_id
    where u.status <> 'undone'
      -- A photo or paper goes where its record goes, and stays kept after that record is taken off.
      and not exists (select 1 from horsegpt.care_records c where c.animal_id = u.animal_id and (u.file_path = any (c.file_paths) or u.file_path = c.details ->> 'filePath')
                         and horsegpt.health_kept(c.animal_id, c.area_code, c.kind, c.only_me))
      and not exists (select 1 from horsegpt.care_record_history h where h.animal_id = u.animal_id and h.action = 'removed' and h.put_back_at is null
                         and (h.before -> 'file_paths' ? u.file_path or u.file_path = h.before -> 'details' ->> 'filePath')
                         and horsegpt.health_kept(h.animal_id, h.area_code, h.before ->> 'kind', (h.before ->> 'only_me')::boolean))
    order by u.created_at desc limit 200);
$function$;
CREATE OR REPLACE FUNCTION horsegpt.my_listing_inquiries()
 RETURNS TABLE(id uuid, listing_id uuid, listing_title text, buyer_label text, kind text, body text, offer_cents bigint, status text, dm_thread_id uuid, created_at timestamp with time zone, lead_id uuid, lead_status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select i.id, i.listing_id, l.title, horsegpt.member_label(i.buyer_id, null), i.kind, i.body, i.offer_cents, i.status,
         i.dm_thread_id, i.created_at, ld.id, ld.status
  from horsegpt.listing_inquiries i join horsegpt.listings l on l.id = i.listing_id
  left join lateral (select sl.id, sl.status from horsegpt.sales_leads sl
                     where sl.listing_ref = i.listing_id and sl.buyer_user_id = i.buyer_id
                     order by sl.created_at desc limit 1) ld on true
  where horsegpt.is_member() and (l.seller_id = (select auth.uid())
        or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id)))
    and not horsegpt.blocked_by_me(i.buyer_id)
  order by i.created_at desc
  limit 500;
$function$;
drop table if exists horsegpt.listing_groups, horsegpt.listing_price_changes, horsegpt.listing_private, horsegpt.listing_questions, horsegpt.market_notices, horsegpt.market_wants cascade;
drop function if exists
  horsegpt.ad_cleared(uuid,text),
  horsegpt.ad_mark(horsegpt.listings),
  horsegpt.ad_content(horsegpt.listings),
  horsegpt.ad_up_days(),
  horsegpt.guard_listing_minor(),
  horsegpt.inquiry_quiet(uuid,uuid),
  horsegpt.is_my_child(uuid),
  horsegpt.listing_groups_set(uuid,uuid[]),
  horsegpt.listing_open_to(uuid,uuid),
  horsegpt.listing_parent_answer(uuid,boolean,text),
  horsegpt.listing_private_save(uuid,jsonb),
  horsegpt.listing_question_answer(uuid,text),
  horsegpt.listing_question_ask(uuid,text),
  horsegpt.listing_question_drop(uuid),
  horsegpt.listing_questions_list(uuid),
  horsegpt.listing_section(text,jsonb),
  horsegpt.listing_touch(uuid,text),
  horsegpt.market_acts_for(uuid,uuid),
  horsegpt.market_ad_fits(horsegpt.listings,jsonb,uuid),
  horsegpt.market_alerts_run(),
  horsegpt.market_alert_counts(jsonb),
  horsegpt.market_find(jsonb),
  horsegpt.market_miles(double precision,double precision,double precision,double precision),
  horsegpt.market_muted(uuid,uuid,uuid),
  horsegpt.market_num(text),
  horsegpt.market_quiet(uuid,uuid),
  horsegpt.market_quiet_line(),
  horsegpt.market_quiet_me(uuid,uuid),
  horsegpt.market_tell_parents(uuid,text,text,uuid,text),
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
alter table horsegpt.listings drop column if exists audience, drop column if exists bumped_at, drop column if exists checked_at, drop column if exists drop_from_cents, drop column if exists dropped_at, drop column if exists held_at, drop column if exists hide_sold_price, drop column if exists lat, drop column if exists live_at, drop column if exists lng, drop column if exists nudged_at, drop column if exists parent_ok, drop column if exists sold_at, drop column if exists sold_cents;
alter table horsegpt.tradingpost_orders drop column if exists cancelled_at, drop column if exists done_at;
