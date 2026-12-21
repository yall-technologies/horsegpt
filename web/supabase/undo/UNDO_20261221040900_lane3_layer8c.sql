drop function if exists horsegpt.lane3_hydrate_on_claim(uuid, uuid, text);
drop function if exists horsegpt.lane3_hydrate_on_claim(uuid, uuid);
drop table if exists horsegpt.lane3_circle_members;
delete from horsegpt.lane3_circles where circle_key in ('AX-P145-incentive', 'AX-P145-station', 'AX-P145-assoc', 'AX-P145-deadline');
drop table if exists horsegpt.lane3_circles;
drop table if exists horsegpt.lane3_app_homes;
drop table if exists horsegpt.lane3_raw_intake;
delete from ident.things where thing_uuid = 'a0000001-0000-4000-8000-00000000a001';
