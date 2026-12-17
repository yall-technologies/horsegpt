-- Undo 20261217211000: put back the purpose check without 'ai_training' (fails if any ai_training rows exist).
alter table horsegpt_lockbox.consent_records drop constraint consent_records_purpose_check;
alter table horsegpt_lockbox.consent_records add constraint consent_records_purpose_check check (purpose = any (array['child_account'::text, 'child_photos'::text, 'child_full_name'::text]));
