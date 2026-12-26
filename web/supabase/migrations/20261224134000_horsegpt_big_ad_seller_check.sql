-- Only a few ads over a set price can go live a day, and Admin can also ask such a seller for a confirmed cell number.
-- That check starts off: no code can be texted yet, so nobody could confirm a cell. All three are Admin settings. "Call for price" and an ad with no price count as over the line, or they would be the way around it.
-- The day's count goes by when an ad went live (big_live_at), so old drafts count on the day they are published.
-- Drafts are always fine. Ads already live stay live until their price goes up or they are put back up. Changes no member data.
-- Undo: web/supabase/undo/UNDO_20261224134000_horsegpt_big_ad_seller_check.sql
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('big_ad_needs_cell', '"off"'::jsonb, false, true, 'on: a high-price ad goes live only if its seller has a confirmed cell number. off: no cell is asked for. Turn it on once codes can be texted, or nobody new can post one.', 'text', null, null, 3, false, 'Confirmed cell for high-price ads', 'Marketplace', null),
  ('big_ad_over_cents', '250000'::jsonb, false, true, 'An ad priced over this, or "call for price", counts as a high-price ad. In cents.', 'integer', 0, 100000000, null, false, 'High-price ads start over', 'Marketplace', 'cents'),
  ('big_ads_per_day', '3'::jsonb, false, true, 'New high-price ads one member can put live in a day.', 'integer', 1, 100, null, false, 'High-price ads a day', 'Marketplace', 'ads')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'marketplace', s.category, s.value_kind, case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end, s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s where s.key in ('big_ad_needs_cell', 'big_ad_over_cents', 'big_ads_per_day')
on conflict (key) do nothing;

alter table horsegpt.listings add column if not exists big_live_at timestamptz;
comment on column horsegpt.listings.big_live_at is 'When this ad last went live as a high-price ad. Written by guard_big_ad only.';

create or replace function horsegpt.listing_is_big(p_price bigint, p_mode text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_mode <> 'free' and (p_mode = 'call' or p_price is null or p_price > coalesce(horsegpt.setting_int('big_ad_over_cents'), 0));
$$;

create or replace function horsegpt.guard_big_ad()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_day integer := coalesce(horsegpt.setting_int('big_ads_per_day'), 0);
begin
  if (select auth.uid()) is null or horsegpt.is_admin() then return new; end if;
  new.big_live_at := case when tg_op = 'UPDATE' then old.big_live_at end; -- a member can't write it
  if new.status <> 'active' or not horsegpt.listing_is_big(new.price_cents, new.price_mode) then return new; end if;
  -- An ad that was already live at this price or more is left alone.
  if tg_op = 'UPDATE' and old.status = 'active' and horsegpt.listing_is_big(old.price_cents, old.price_mode)
     and coalesce(new.price_cents, 0) <= coalesce(old.price_cents, 0) then return new; end if;
  if coalesce((select value #>> '{}' from horsegpt.system_settings where key = 'big_ad_needs_cell'), 'off') = 'on'
     and not exists (select 1 from auth.users u where u.id = new.seller_id and u.phone is not null and u.phone_confirmed_at is not null) then
    raise exception 'HG_SELLER_CHECK: Confirm your cell number under Account before this ad goes live. Until then, save it as a draft.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('big_ad:' || new.seller_id::text, 0));
  if (select count(*) from horsegpt.listings l where l.seller_id = new.seller_id and l.id <> new.id
        and l.big_live_at > now() - interval '1 day') >= v_day then
    raise exception 'HG_BIG_AD_LIMIT: You have put up all the high-price ads you can today. Save this one as a draft and publish it tomorrow.' using errcode = 'P0001';
  end if;
  new.big_live_at := now();
  return new;
end $$;
-- Named to run after guard_listing, which settles the price first.
create trigger zz_guard_big_ad before insert or update of status, price_cents, price_mode, big_live_at on horsegpt.listings
  for each row execute function horsegpt.guard_big_ad();
revoke all on function horsegpt.listing_is_big(bigint, text) from public, anon, authenticated;
revoke all on function horsegpt.guard_big_ad() from public, anon, authenticated;
