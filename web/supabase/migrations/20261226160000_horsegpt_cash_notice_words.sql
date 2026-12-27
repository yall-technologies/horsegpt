-- The wallet's notice in plain words, without a company name. Only the starting words are changed: words an admin has written since are kept.
-- Still draft wording: the attorney has not approved it yet. No table or rule changes.
-- Undo: web/supabase/undo/UNDO_20261226160000_horsegpt_cash_notice_words.sql
update horsegpt.system_settings set value = '"This wallet is not a bank account and is not FDIC insured."'::jsonb
 where key = 'cash_notice' and value = '"Yalls Cash is not a bank account and is not FDIC insured."'::jsonb;
