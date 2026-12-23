-- Undo for 20261223030200_horsegpt_bidirectional_graph_and_compliance.sql

drop function if exists horsegpt.lane1_broadcast_open_in_tz(uuid, text);
drop function if exists horsegpt.corral_create_post_as_page(text, text, text, uuid, uuid, text, uuid[]);
drop function if exists horsegpt.graph_traverse_bidirectional(uuid, integer, text[]);
drop function if exists horsegpt.graph_inverse_relation(text);

drop index if exists horsegpt.idx_corral_posts_tagged_entities;
drop index if exists horsegpt.idx_corral_posts_posted_as;

alter table horsegpt.corral_posts drop column if exists tagged_entity_uuids;
alter table horsegpt.corral_posts drop column if exists posted_as_kind;
alter table horsegpt.corral_posts drop column if exists posted_as_thing_uuid;
