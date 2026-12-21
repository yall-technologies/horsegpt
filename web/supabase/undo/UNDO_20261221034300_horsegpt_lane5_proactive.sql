-- Undo Lane 5 proactive extras. Day-1 trigger rows stay.
drop function if exists horsegpt.proactive_enqueue(uuid, text, text, text);
drop table if exists horsegpt.proactive_greetings;
drop table if exists horsegpt.proactive_opt_in;
delete from horsegpt.proactive_triggers
 where slug in ('coggins_expiring','showday_closing','earnings_win','tradingpost_match','stallionrow_match','haulroute_match','profile_claimed');
alter table horsegpt.proactive_nudges drop column if exists channel;
alter table horsegpt.proactive_nudges drop column if exists card_title;
alter table horsegpt.proactive_nudges drop column if exists href;
alter table horsegpt.proactive_triggers drop column if exists watch_kind;
