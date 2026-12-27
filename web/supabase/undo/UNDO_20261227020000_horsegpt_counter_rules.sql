-- Undo of 20261227020000_horsegpt_counter_rules.sql. Put the older web version back first. Any of these numbers, words and switches changed in Admin go with them.
delete from horsegpt.ai_tool_registry where tool_key = 'reorder_feed_from_store';
delete from horsegpt.feature_flags where key in ('app_countertop', 'store_house_accounts', 'store_member_orders', 'store_deliveries', 'store_low_stock', 'store_members_shown', 'store_timer');
delete from horsegpt.setting_definitions where key in ('store_terms_days', 'store_accounts_max', 'store_places_max', 'store_zones_max', 'store_stops_max', 'store_repeats_max', 'store_product_kinds', 'store_exempt_reasons', 'store_zone_names', 'store_tax_note');
delete from horsegpt.system_settings where key in ('store_terms_days', 'store_accounts_max', 'store_places_max', 'store_zones_max', 'store_stops_max', 'store_repeats_max', 'store_product_kinds', 'store_exempt_reasons', 'store_zone_names', 'store_tax_note');
