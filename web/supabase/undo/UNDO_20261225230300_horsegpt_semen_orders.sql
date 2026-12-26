-- Undo of 20261225230300_horsegpt_semen_orders.sql. Take the screens back first: they read this. Semen orders go with it. What was drawn from the frozen stock stays in the log.
drop table if exists horsegpt.semen_orders;
drop function if exists horsegpt.my_semen_orders();
drop function if exists horsegpt.semen_order_move(uuid, text, jsonb);
drop function if exists horsegpt.semen_order_ask(uuid, text, int, date, text, text, text, text);
drop function if exists horsegpt.semen_stock(uuid);
delete from core.graph_pathways where source_table in ('semen_orders');
delete from core.node_sources where home_table in ('semen_orders');
