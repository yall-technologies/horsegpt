-- Every number, list, set of words and switch CounterTop (the feed and tack store) goes by, as Admin settings at their starting values, and its one AI tool, switched off. Adds rows only.
-- Undo: supabase/undo/UNDO_20261227020000_horsegpt_counter_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('store_terms_days', '30'::jsonb, false, false, 'How many days a house account has to pay a statement, unless the store or the account says otherwise.', 'integer', 0, 120, null, false, 'Days to pay a statement', 'CounterTop', 'days'),
  ('store_accounts_max', '2000'::jsonb, false, false, 'The most house accounts one store can hold.', 'integer', 1, 100000, null, false, 'House accounts in one store', 'CounterTop', 'accounts'),
  ('store_places_max', '20'::jsonb, false, false, 'The most stock places one store can hold, like a hay barn or a second shop.', 'integer', 1, 200, null, false, 'Stock places in one store', 'CounterTop', 'places'),
  ('store_zones_max', '30'::jsonb, false, false, 'The most delivery areas one store can hold.', 'integer', 1, 200, null, false, 'Delivery areas in one store', 'CounterTop', 'areas'),
  ('store_stops_max', '60'::jsonb, false, false, 'The most stops on one delivery day.', 'integer', 1, 500, null, false, 'Stops on a delivery day', 'CounterTop', 'stops'),
  ('store_repeats_max', '20'::jsonb, false, false, 'The most repeat orders one member can keep.', 'integer', 1, 200, null, false, 'Repeat orders a member can keep', 'CounterTop', 'orders'),
  ('store_product_kinds', to_jsonb('Grain and feed; Hay; Supplements; Bedding; Tack; Fly control; Health supplies; Fencing; Ranch supplies; Clothing; Other'::text), false, false, 'Kinds of product a store can pick from. A store can also type its own. Separate them with semicolons.', 'text', null, null, 2000, false, 'Kinds of product', 'CounterTop', null),
  ('store_exempt_reasons', to_jsonb('Farm or ranch use; Feed for animals raised for sale; Bought to sell again; Nonprofit or school; Government; Other'::text), false, false, 'Why a buyer pays no sales tax. The store picks one and keeps the buyer''s form. Separate them with semicolons.', 'text', null, null, 2000, false, 'Reasons for no sales tax', 'CounterTop', null),
  ('store_zone_names', to_jsonb('In town; Within 10 miles; 10 to 25 miles; 25 to 50 miles'::text), false, false, 'Names a store can start its delivery areas from. Separate them with semicolons.', 'text', null, null, 1000, false, 'Starting names for delivery areas', 'CounterTop', null),
  ('store_tax_note', to_jsonb('You set your own tax rate and what is taxed. HorseGPT doesn''t work out what tax you owe. Ask your tax adviser.'::text), false, false, 'Shown to a store beside its tax settings and tax totals.', 'text', null, null, 500, false, 'Words beside store tax', 'CounterTop', null)
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'feed-tack-store', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('store_terms_days', 'store_accounts_max', 'store_places_max', 'store_zones_max', 'store_stops_max', 'store_repeats_max', 'store_product_kinds', 'store_exempt_reasons', 'store_zone_names', 'store_tax_note')
on conflict (key) do nothing;

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('app_countertop', true, false, 'CounterTop, the feed and tack store app. Off hides its screens and keeps everything saved.'),
  ('store_house_accounts', true, false, 'Stores can let a buyer charge to an account and pay a statement. Nothing here moves money: the store writes down what was paid.'),
  ('store_member_orders', true, false, 'Members can pick their store and order from it. Off, members can''t order from stores that use CounterTop.'),
  ('store_deliveries', true, false, 'Stores can deliver by area, plan a delivery day and add a photo at each stop.'),
  ('store_low_stock', true, false, 'When feed runs low in a member''s barn, it offers an order to their store. Nothing is sent until they tap.'),
  ('store_members_shown', true, false, 'A store''s page lists the members who picked it. Each member can leave themselves out.'),
  ('store_timer', false, false, 'Tells a store when its statement day comes, reminds members of repeat orders, and sends the ones they set to send themselves. Off, people do it by hand.')
on conflict (key) do nothing;

-- The AI's one tool here: an order for feed running low, sent only when the member taps Confirm. It starts off, so the AI is sent what it is sent today.
insert into horsegpt.ai_tool_registry (tool_key, app_id, risk_tier, enabled, hot_path, description, always_on, ai_tools, words, pages) values
  ('reorder_feed_from_store', 'feed-tack-store', 'high_risk_write', false, false,
   'Order the feed and supplies running low from the member''s own store, up to a most they name, after they tap Confirm',
   false, '{reorder_feed}', '{reorder,order more,running low,feed store,pienso,tienda,pedir}', '{/barn/stock,/my-store}')
on conflict (tool_key) do nothing;
