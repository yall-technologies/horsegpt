-- Parent consent: allow purpose 'ai_training' in horsegpt_lockbox.consent_records.
-- guardian_add_child and guardian_set_child_ai_training insert purpose 'ai_training'; before this, "Add child rider"
-- with the AI training box ticked failed on the old check. Applied live on HorseGPT APP 2026-12-16 08:31:58Z after a backup.
-- Undo: supabase/undo/UNDO_20261217211000_horsegpt_consent_ai_training_purpose.sql
alter table horsegpt_lockbox.consent_records drop constraint consent_records_purpose_check;
alter table horsegpt_lockbox.consent_records add constraint consent_records_purpose_check check (purpose = any (array['child_account'::text, 'child_photos'::text, 'child_full_name'::text, 'ai_training'::text]));
