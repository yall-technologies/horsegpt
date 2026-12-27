-- Undo of 20261227050100_horsegpt_legal_papers.sql. Put the older web version back first. Papers made in DealPapers keep their words and signatures. Ones never sent are removed, because the rule that hides them goes away.
drop trigger if exists accounts_papers_left on horsegpt.accounts;
drop trigger if exists dealpapers_signed on horsegpt.dealpapers;
drop trigger if exists dealpapers_guard on horsegpt.dealpapers;
delete from horsegpt.dealpapers where made_here and sent_at is null and status <> 'signed';
drop policy if exists dealpapers_unsent on horsegpt.dealpapers;
drop function if exists horsegpt.papers_left();
drop function if exists horsegpt.papers_signed();
drop function if exists horsegpt.papers_guard();
drop function if exists horsegpt.papers_calendar(uuid);
drop function if exists horsegpt.paper_off(uuid);
drop function if exists horsegpt.paper_hand_signed(uuid, date);
drop function if exists horsegpt.paper_send(uuid, text, text);
drop function if exists horsegpt.paper_save(uuid, text, uuid, jsonb);
drop function if exists horsegpt.papers_missing(uuid);
drop function if exists horsegpt.papers_words(text, jsonb, jsonb);
drop function if exists horsegpt.papers_other(text);
drop function if exists horsegpt.papers_count_send(text, uuid);
drop function if exists horsegpt.papers_owns(uuid, uuid);
drop table if exists horsegpt.legal_sends;
drop index if exists horsegpt.dealpapers_made_idx;
alter table horsegpt.dealpapers drop column if exists made_here, drop column if exists template_key, drop column if exists facts, drop column if exists maker_role, drop column if exists other_role, drop column if exists draft_wording, drop column if exists sent_at,
  drop column if exists off_at, drop column if exists hand_signed_on, drop column if exists starts_on, drop column if exists ends_on, drop column if exists notice_on;
delete from core.node_sources where home_table in ('legal_sends');
