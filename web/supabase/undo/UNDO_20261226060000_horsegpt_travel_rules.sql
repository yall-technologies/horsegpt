-- Undo of 20261226060000_horsegpt_travel_rules.sql. Put the older web version back first: the new one reads these settings.
delete from core.node_sources where home_table in ('horse_entry_rules', 'horse_outbreak_orders');
drop function if exists horsegpt.horse_outbreak_order_save(uuid, jsonb);
drop table if exists horsegpt.horse_outbreak_orders;
drop function if exists horsegpt.horse_entry_rule_save(text, jsonb);
drop table if exists horsegpt.horse_entry_rules;
delete from horsegpt.setting_definitions where app_id = 'travel-hauling' and key in ('trip_people_per_day', 'trip_share_days', 'trip_updates_per_day', 'travel_rest_hours', 'travel_rest_minutes', 'travel_day_hours', 'travel_speed_mph', 'travel_road_percent', 'travel_heat_index_f', 'travel_cold_f', 'travel_rain_percent', 'travel_coggins_months', 'travel_certificate_days', 'trip_rows_max', 'haul_requests_per_day', 'haul_reviews_per_day', 'stop_reviews_per_day', 'stop_fixes_per_day', 'packing_lists_max', 'rig_due_soon_days', 'weather_places_max', 'weather_days', 'travel_packing_list');
delete from horsegpt.system_settings where key in ('trip_people_per_day', 'trip_share_days', 'trip_updates_per_day', 'travel_rest_hours', 'travel_rest_minutes', 'travel_day_hours', 'travel_speed_mph', 'travel_road_percent', 'travel_heat_index_f', 'travel_cold_f', 'travel_rain_percent', 'travel_coggins_months', 'travel_certificate_days', 'trip_rows_max', 'haul_requests_per_day', 'haul_reviews_per_day', 'stop_reviews_per_day', 'stop_fixes_per_day', 'packing_lists_max', 'rig_due_soon_days', 'weather_places_max', 'weather_days', 'travel_packing_list');
delete from horsegpt.feature_flags where key in ('trip_sharing', 'haul_requests', 'haul_reviews', 'stop_reviews', 'weather_official_alerts');
