-- Undo for 20261226169990_horsegpt_one_horse_lookup: takes away only what it added. The older functions it calls were never changed. Put the app's code from before it back first.
begin;
drop function if exists horsegpt.my_care_horse_cards(uuid[]);
drop function if exists horsegpt._my_care_horse_ids(uuid[]);
commit;
