-- Undo of 20261226152010_horsegpt_mark_test_account.sql: the account counts as a member's again. It was not marked before.
update horsegpt.accounts set is_test = false where user_id = '1c61fb7b-ecb8-406e-afbd-54c85a9edefb' and is_test;
