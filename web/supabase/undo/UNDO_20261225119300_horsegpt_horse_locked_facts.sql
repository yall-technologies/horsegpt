-- Undo of 20261225119300_horsegpt_horse_locked_facts.sql. Take the screens back first. Horses keep every fact; only the locks go.
drop trigger if exists data_fixes_put_right on horsegpt.data_fixes;
drop trigger if exists animal_parentage_guard_locked on horsegpt.animal_parentage;
drop trigger if exists animals_guard_locked on horsegpt.animals;
drop function if exists horsegpt.horse_claim_applied();
drop function if exists horsegpt.guard_horse_locked_parent();
drop function if exists horsegpt.guard_horse_locked();
drop function if exists horsegpt.horse_lock_passes();
drop function if exists horsegpt.horse_locked(uuid);
delete from horsegpt.setting_definitions where key = 'horse_locked_facts';
delete from horsegpt.system_settings where key = 'horse_locked_facts';
