-- Undo of 20261225210300_horsegpt_market_shops.sql. Put the older web version back first. What members saved in the new tables goes with them.
drop trigger if exists shop_follow_deal on horsegpt.tradingpost_orders;
delete from core.node_sources where home_table in ('shop_codes', 'shop_order_lines', 'shop_orders', 'shop_products', 'shop_reorders', 'shop_variants', 'shops');
drop table if exists horsegpt.shop_codes, horsegpt.shop_order_lines, horsegpt.shop_orders, horsegpt.shop_products, horsegpt.shop_reorders, horsegpt.shop_variants, horsegpt.shops cascade;
drop function if exists
  horsegpt.can_see_shop(uuid),
  horsegpt.can_see_shop_order(uuid),
  horsegpt.market_parent_waiting(),
  horsegpt.shop_add_lines(uuid,jsonb),
  horsegpt.shop_basket(uuid,jsonb,text,boolean),
  horsegpt.shop_booth_sale(uuid,text,jsonb,jsonb),
  horsegpt.shop_booth_undo(uuid),
  horsegpt.shop_code_save(uuid,jsonb),
  horsegpt.shop_find(jsonb),
  horsegpt.shop_follow_deal(),
  horsegpt.shop_is_mine(uuid),
  horsegpt.shop_numbers(uuid,integer),
  horsegpt.shop_order_move(uuid,text,text,text),
  horsegpt.shop_order_parent(uuid,boolean),
  horsegpt.shop_order_place(uuid,jsonb,jsonb),
  horsegpt.shop_order_start(uuid),
  horsegpt.shop_orders_list(uuid),
  horsegpt.shop_product_save(uuid,uuid,jsonb),
  horsegpt.shop_put_back(uuid),
  horsegpt.shop_reminders_run(),
  horsegpt.shop_reorder_set(uuid,integer),
  horsegpt.shop_save(jsonb),
  horsegpt.shop_stock_set(uuid,integer),
  horsegpt.shop_take_stock(uuid,boolean) cascade;
