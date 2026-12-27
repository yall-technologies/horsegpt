-- Undo of 20261227020300_horsegpt_counter_accounts.sql. Put the older web version back first. What members saved in the new tables goes with them.
drop function if exists
  horsegpt.store_account_lines(uuid),
  horsegpt.store_account_mine(uuid),
  horsegpt.store_account_pay(uuid,text,bigint,text,text),
  horsegpt.store_account_save(uuid,uuid,jsonb),
  horsegpt.store_accounts_list(uuid),
  horsegpt.store_apply(uuid),
  horsegpt.store_entry_undo(uuid),
  horsegpt.store_money_must(uuid),
  horsegpt.store_numbers(uuid,date,date),
  horsegpt.store_statement_make(uuid),
  horsegpt.store_statements(uuid) cascade;
