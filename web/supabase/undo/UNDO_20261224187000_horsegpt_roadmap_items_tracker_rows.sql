-- Takes the 129 added rows back out, but keeps any that work has started on, and restores S-0-04-99's old order and wording.
delete from horsegpt.roadmap_items
 where source_citation = 'drive:HorseGPT_wave_1_checklist/' || item_id
   and status = 'APPROVED_FOR_BUILD';

update horsegpt.roadmap_items
   set sequence_order = 2015,
       title = 'Admin Studio Build Tracker UI + host API lock + bloat & blueprint guards (feat/admin-build-tracker)',
       spec = 'app=admin-studio | lane=road | owner=Andy'
 where item_id = 'S-0-04-99';
