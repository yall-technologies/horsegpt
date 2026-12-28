-- Undo of 20261227010300_horsegpt_social_more_writing.sql. Put the older web version back first. What members kept stays in its tables until the tables file is undone.
drop trigger if exists posts_went_up on horsegpt.posts;
CREATE OR REPLACE FUNCTION horsegpt.comment_do(p_id uuid, p_what text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); c horsegpt.post_comments%rowtype;
begin
  select * into c from horsegpt.post_comments x where x.id = p_id;
  if c.id is null or not horsegpt.can_see_post(c.post_id) or not horsegpt.comment_open(c) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_what = 'like' then insert into horsegpt.comment_likes (comment_id, user_id) values (p_id, v_me) on conflict do nothing; return; end if;
  if p_what = 'unlike' then delete from horsegpt.comment_likes l where l.comment_id = p_id and l.user_id = v_me; return; end if;
  if horsegpt.post_author(c.post_id) is distinct from v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if p_what = 'pin' then
    update horsegpt.post_comments x set pinned_at = null where x.post_id = c.post_id and x.pinned_at is not null;
    update horsegpt.post_comments x set pinned_at = now() where x.id = coalesce(c.parent_id, c.id);
  elsif p_what = 'unpin' then update horsegpt.post_comments x set pinned_at = null where x.id = p_id;
  elsif p_what = 'tuck' then update horsegpt.post_comments x set tucked_at = now(), pinned_at = null where x.id = p_id;
  elsif p_what = 'untuck' then update horsegpt.post_comments x set tucked_at = null where x.id = p_id;
  else raise exception 'HG_BAD_KIND' using errcode = '22023'; end if;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.tell_parent_of_numbers(p_animal uuid, p_what text, p_link text, p_who uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_horse text;
begin
  if p_who is null or not horsegpt.is_minor_account(p_who) then return; end if;
  select left(coalesce(a.barn_name, a.name), 80) into v_horse from horsegpt.animals a where a.id = p_animal;
  perform horsegpt.notify(p.user_id, 'safety', 'child_shared_numbers', left(horsegpt.display_name(p_who), 80) || ' put phone numbers on a ' || p_what || ' for ' || v_horse,
      'Anyone who opens the link sees them. Open it to check what shows.', p_link, p_who)
    from (select distinct lp.user_id from horsegpt_lockbox.links lm join horsegpt_lockbox.guardian_links g on g.minor_link = lm.link_id
            join horsegpt_lockbox.links lp on lp.link_id = g.guardian_link
           where lm.user_id = p_who and g.approved_at is not null and g.ended_at is null) p;
end $function$;

drop function if exists horsegpt.set_save(text, text, text, uuid);
drop function if exists horsegpt.set_put(uuid, uuid, boolean);
drop function if exists horsegpt.set_person(uuid, uuid, boolean);
drop function if exists horsegpt.set_drop(uuid);
drop function if exists horsegpt.posts_went_up();
drop function if exists horsegpt.post_write_more(jsonb);
drop function if exists horsegpt.post_part(uuid, text, uuid);
drop function if exists horsegpt.post_file_home(uuid, uuid, text);
drop function if exists horsegpt.post_extras_put(uuid, jsonb);
drop function if exists horsegpt.post_boost(uuid);
drop function if exists horsegpt.post_ask_with(uuid);
drop function if exists horsegpt.note_write(uuid, text, text);
drop function if exists horsegpt.note_do(uuid, text);
drop function if exists horsegpt.live_shown(uuid);
drop function if exists horsegpt.live_stream_set(uuid, uuid, text, text);
drop function if exists horsegpt.live_replay_set(uuid, text, integer);
drop function if exists horsegpt.live_do(uuid, text);
drop function if exists horsegpt.live_ages_ok(uuid, uuid);
drop function if exists horsegpt.links_save(uuid, jsonb);
drop function if exists horsegpt.group_more_set(uuid, boolean, boolean, text[]);
drop function if exists horsegpt.group_keep(uuid, boolean);
drop function if exists horsegpt.friend_ask(uuid, text);
drop function if exists horsegpt.day_add(integer);
drop function if exists horsegpt.break_set(integer);
