-- Undo of 20261227020100_horsegpt_counter_tables.sql. Put the older web version back first. What members saved in the new tables goes with them.
delete from core.node_sources where home_table in ('store_accounts', 'store_barn_links', 'store_entries', 'store_items', 'store_members', 'store_place_stock', 'store_places', 'store_repeats', 'store_routes', 'store_setup', 'store_specials', 'store_stops', 'store_zones');
drop table if exists horsegpt.store_accounts, horsegpt.store_barn_links, horsegpt.store_entries, horsegpt.store_items, horsegpt.store_members, horsegpt.store_place_stock, horsegpt.store_places, horsegpt.store_repeats, horsegpt.store_routes, horsegpt.store_setup, horsegpt.store_specials, horsegpt.store_stops, horsegpt.store_zones cascade;
drop index if exists horsegpt.shop_orders_account_idx;
drop index if exists horsegpt.shop_orders_place_idx;
drop index if exists horsegpt.shop_orders_zone_idx;
alter table horsegpt.shop_orders drop column if exists account_id, drop column if exists deliver_on, drop column if exists deposit_cents, drop column if exists exempt_reason, drop column if exists place_id, drop column if exists tax_cents, drop column if exists zone_id;
