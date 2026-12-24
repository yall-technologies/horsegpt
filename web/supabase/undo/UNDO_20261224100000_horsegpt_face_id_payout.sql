-- Undo: payouts stop asking for Face ID. Members would have to link their devices again after a redo.
drop trigger if exists guard_payout_face_id on horsegpt.affiliate_gate2;
drop function if exists horsegpt.guard_payout_face_id();
drop function if exists horsegpt.passkey_proof_use(uuid);
delete from horsegpt.setting_definitions where key in ('payout_face_id', 'payout_face_id_minutes');
delete from horsegpt.system_settings where key in ('payout_face_id', 'payout_face_id_minutes');
drop table if exists horsegpt.passkey_challenges;
drop table if exists horsegpt.user_passkeys;
