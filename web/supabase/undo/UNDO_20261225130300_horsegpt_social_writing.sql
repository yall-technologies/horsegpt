-- Undo of 20261225130300_horsegpt_social_writing.sql. Put the older web version back first. Undo 20261225130400 first. What members wrote stays.
drop trigger if exists posts_words on horsegpt.posts;
grant update (audience, body, media, team_profile_id) on horsegpt.posts to authenticated;
drop policy if exists horsegpt_post_media_page_insert on storage.objects;
drop policy if exists horsegpt_post_media_page_select on storage.objects;
drop policy if exists horsegpt_post_media_kept on storage.objects;
CREATE OR REPLACE FUNCTION horsegpt.on_social_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_table_name = 'post_comments' then
    perform horsegpt.notify(horsegpt.post_author(new.post_id), 'comments', 'new_comment', 'New comment on your post',
                            left(new.body, 140), '/posts/' || new.post_id, new.author, 'post', new.post_id);
  elsif tg_table_name = 'post_reactions' then
    perform horsegpt.notify(horsegpt.post_author(new.post_id), 'reactions', 'new_reaction', 'Someone reacted to your post',
                            null, '/posts/' || new.post_id, new.user_id, 'post', new.post_id);
  elsif tg_table_name = 'post_tags' and new.tag_kind = 'member' then
    perform horsegpt.notify(new.tag_id, 'mentions', 'mentioned', 'You were tagged in a post', null,
                            '/posts/' || new.post_id, horsegpt.post_author(new.post_id), 'post', new.post_id);
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_social_rows()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_limit int; v_count int;
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_admin() then
      if tg_table_name = 'posts' then
        v_limit := horsegpt.setting_int('posts_per_day', 30);
        select count(*) into v_count from horsegpt.posts p where p.author = new.author and p.created_at > now() - interval '1 day';
      else
        v_limit := horsegpt.setting_int('comments_per_day', 100);
        select count(*) into v_count from horsegpt.post_comments c where c.author = new.author and c.created_at > now() - interval '1 day';
      end if;
      if v_count >= v_limit then
        raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', v_limit using errcode = '54000';
      end if;
    end if;
  elsif (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
        and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $function$;

drop function if exists horsegpt.comment_write(uuid, text, uuid, text);
drop function if exists horsegpt.social_prefs_set(text, text, boolean, boolean);
drop function if exists horsegpt.my_people();
drop function if exists horsegpt.social_list_put(uuid, uuid, boolean);
drop function if exists horsegpt.social_list_save(text, boolean);
drop function if exists horsegpt.my_feed_choices();
drop function if exists horsegpt.feed_choice_set(text, text, text, boolean, integer);
drop function if exists horsegpt.posts_seen(uuid[], integer, boolean, boolean);
drop function if exists horsegpt.post_keep(uuid, text);
drop function if exists horsegpt.post_do(uuid, text);
drop function if exists horsegpt.posts_publish_due();
drop function if exists horsegpt.post_go_live(uuid, timestamp with time zone);
drop function if exists horsegpt.post_announce(uuid, boolean);
drop function if exists horsegpt.post_tell(horsegpt.posts, uuid, text, text, text, text, text);
drop function if exists horsegpt.post_home(uuid, uuid);
drop function if exists horsegpt.post_file_free(text);
drop function if exists horsegpt.page_file_mine(text);
drop function if exists horsegpt.share_facts(text, uuid);
drop function if exists horsegpt.post_place(uuid, text);
drop function if exists horsegpt.post_next(horsegpt.posts);
drop function if exists horsegpt.group_link_stop(uuid, uuid, text, text, text[], text[]);
drop function if exists horsegpt.post_ask_group(uuid);
drop function if exists horsegpt.comment_do(uuid, text);
drop function if exists horsegpt.comment_edit(uuid, text);
drop function if exists horsegpt.social_list_drop(uuid);
drop function if exists horsegpt.poll_vote(uuid, integer);
drop function if exists horsegpt.story_highlight_set(uuid, text);
drop function if exists horsegpt.post_write(jsonb);
drop function if exists horsegpt.posts_words();
drop function if exists horsegpt.social_lists_leave(uuid);
drop function if exists horsegpt.watch_history_clear();
