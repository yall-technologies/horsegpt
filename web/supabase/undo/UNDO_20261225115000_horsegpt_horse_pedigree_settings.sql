-- Undo of 20261225115000_horsegpt_horse_pedigree_settings.sql. The screens fall back to the numbers in their config.
delete from horsegpt.setting_definitions where key in ('horse_pedigree_most', 'horse_pedigree_first', 'horse_siblings_shown', 'horse_compare_max');
delete from horsegpt.system_settings where key in ('horse_pedigree_most', 'horse_pedigree_first', 'horse_siblings_shown', 'horse_compare_max');
