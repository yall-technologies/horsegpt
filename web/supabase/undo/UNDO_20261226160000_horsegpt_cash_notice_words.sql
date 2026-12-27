-- Puts the wallet's first notice back, unless an admin has written other words since.
update horsegpt.system_settings set value = '"Yalls Cash is not a bank account and is not FDIC insured."'::jsonb
 where key = 'cash_notice' and value = '"This wallet is not a bank account and is not FDIC insured."'::jsonb;
