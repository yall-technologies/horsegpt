-- Undo 20261217260000_horsegpt_event_ticket_orders (drops the card ticket sales table: export it first if it holds real rows).
drop function if exists horsegpt.record_ticket_order(text, uuid, uuid, uuid, integer, integer, text, text, text, boolean);
drop function if exists horsegpt.refund_ticket_order(text);
drop table if exists horsegpt.event_ticket_orders;
