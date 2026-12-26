-- Undo for 20261225190300_horsegpt_biz_work: puts back the functions that were there before and takes away the new ones.
begin;
drop function if exists horsegpt.biz_visit_keep(uuid,uuid);
drop function if exists horsegpt.biz_workbooks_of(uuid,uuid);
drop function if exists horsegpt.biz_workbook_save(uuid,jsonb);
drop function if exists horsegpt.biz_clients_of(uuid,uuid);
drop function if exists horsegpt.biz_client_save(uuid,jsonb);
drop function if exists horsegpt.biz_job_move(uuid,text,timestamp with time zone,text);
drop function if exists horsegpt.biz_jobs_of(uuid,uuid);
drop function if exists horsegpt.biz_ask_answer(uuid,text,uuid);
drop function if exists horsegpt.biz_quote_send(uuid,uuid,jsonb);
drop function if exists horsegpt.biz_client_from(uuid,uuid);
drop function if exists horsegpt.biz_ask_seen(uuid,uuid);
drop function if exists horsegpt.biz_asks_for(uuid,uuid);
drop function if exists horsegpt.my_asks(uuid);
drop function if exists horsegpt.biz_ask_send(jsonb);
drop function if exists horsegpt.biz_ask_fits(uuid,uuid);
drop function if exists horsegpt.biz_ask_card(uuid,uuid);
commit;
