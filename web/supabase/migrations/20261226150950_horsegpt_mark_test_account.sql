-- One more account is a test account; the owner confirmed it on 2026-12-29. Marks that one row, so 20261226150900 hides what it made from
-- real members. A file of its own, so either one can be undone alone. Where the account doesn't exist, nothing changes.
-- Undo: web/supabase/undo/UNDO_20261226150950_horsegpt_mark_test_account.sql
update horsegpt.accounts set is_test = true where user_id = '1c61fb7b-ecb8-406e-afbd-54c85a9edefb' and not is_test;
