-- Undo 20261219110800 (Corral W19). Removes review-post requests and their functions. Posts already made stay.
begin;
drop function if exists horsegpt.my_review_requests();
drop function if exists horsegpt.review_share_answer(uuid, boolean);
drop function if exists horsegpt.review_share_request(uuid);
drop table if exists horsegpt.review_post_requests;
delete from horsegpt.system_settings where key = 'social_review_post_min_rating';
commit;
