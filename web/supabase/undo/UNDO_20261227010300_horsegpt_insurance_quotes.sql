-- Undo of 20261227010300_horsegpt_insurance_quotes.sql. Loses quote requests and answers made since.
drop table if exists horsegpt.stablecover_quotes;
drop function if exists horsegpt.cover_quote_close(uuid), horsegpt.cover_quote_answer(uuid, boolean, text, bigint), horsegpt.cover_quote_send(jsonb), horsegpt.cover_quote_agent(uuid, uuid);
delete from core.node_sources where home_table = 'stablecover_quotes';
