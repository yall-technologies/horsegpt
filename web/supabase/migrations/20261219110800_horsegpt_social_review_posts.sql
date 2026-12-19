-- Corral W19 (Phase 3 Track A), SO-26: a good review becomes a post, only with the reviewer's OK.
--   The reviewed member (seller) asks to share a review rated at least social_review_post_min_rating; the reviewer is
--   told and answers. On yes, a post by the seller quotes the review and tags the reviewer. Off when Admin switches
--   social_review_posts off. Reviews stay Marketplace's; Corral only reads them.
-- Additive only. Undo: supabase/undo/UNDO_20261219110800_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_review_post_min_rating', '4'::jsonb, false, false, 'Lowest review rating that can be shared as a post.', 'integer', 1, 5, 'Review posts: lowest rating', 'Social', 'stars')
on conflict (key) do nothing;

create table horsegpt.review_post_requests (
  review_id uuid primary key references horsegpt.seller_reviews (id) on delete cascade,
  seller_id uuid not null references auth.users (id) on delete cascade,
  reviewer_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  post_id uuid references horsegpt.posts (id) on delete set null,
  asked_at timestamptz not null default now(),
  answered_at timestamptz
);
alter table horsegpt.review_post_requests owner to postgres;
alter table horsegpt.review_post_requests enable row level security;
alter table horsegpt.review_post_requests force row level security;
revoke all on horsegpt.review_post_requests from public, anon, authenticated;
grant select on horsegpt.review_post_requests to authenticated;
grant all on horsegpt.review_post_requests to service_role;
create policy review_post_requests_parties on horsegpt.review_post_requests for select to authenticated
  using (seller_id = (select auth.uid()) or reviewer_id = (select auth.uid()));

-- The seller asks. Returns the request status (pending, or the earlier answer).
create function horsegpt.review_share_request(p_review uuid) returns text
  language plpgsql volatile security definer set search_path = '' as $$
declare r horsegpt.seller_reviews%rowtype; v_status text;
begin
  if not horsegpt.social_switch_on('social_review_posts') then raise exception 'HG_OFF: review posts are switched off right now' using errcode = '42501'; end if;
  select * into r from horsegpt.seller_reviews where id = p_review;
  if not found or r.seller_id <> (select auth.uid()) then raise exception 'HG_NOT_YOURS: only the reviewed member can share a review' using errcode = '42501'; end if;
  if r.rating < coalesce(horsegpt.social_setting_int('social_review_post_min_rating'), 5) then
    raise exception 'HG_LOW_RATING: only good reviews can be shared' using errcode = '22023';
  end if;
  insert into horsegpt.review_post_requests (review_id, seller_id, reviewer_id) values (r.id, r.seller_id, r.reviewer_id)
  on conflict (review_id) do nothing;
  select q.status into v_status from horsegpt.review_post_requests q where q.review_id = r.id;
  if v_status = 'pending' then
    perform horsegpt.notify(r.reviewer_id, 'mentions', 'review_share_ask', horsegpt.display_name(r.seller_id) || ' wants to share your review as a post',
                            left(r.body, 140), '/feed/review-requests', r.seller_id, 'review', r.id);
  end if;
  return v_status;
end $$;
alter function horsegpt.review_share_request(uuid) owner to postgres;
revoke all on function horsegpt.review_share_request(uuid) from public, anon;
grant execute on function horsegpt.review_share_request(uuid) to authenticated;

-- The reviewer answers. On yes the seller's post goes up (everyone can see it), tagging the reviewer.
create function horsegpt.review_share_answer(p_review uuid, p_yes boolean) returns uuid
  language plpgsql volatile security definer set search_path = '' as $$
declare q horsegpt.review_post_requests%rowtype; r horsegpt.seller_reviews%rowtype; v_post uuid;
begin
  select * into q from horsegpt.review_post_requests where review_id = p_review for update;
  if not found or q.reviewer_id <> (select auth.uid()) then raise exception 'HG_NOT_YOURS: only the reviewer answers' using errcode = '42501'; end if;
  if q.status <> 'pending' then return q.post_id; end if;
  if not p_yes then
    update horsegpt.review_post_requests set status = 'declined', answered_at = now() where review_id = p_review;
    return null;
  end if;
  select * into r from horsegpt.seller_reviews where id = p_review;
  insert into horsegpt.posts (author, body, audience)
  values (q.seller_id, left(r.rating || ' out of 5 from ' || coalesce(horsegpt.display_name(q.reviewer_id), 'a member') ||
                            coalesce(': "' || r.body || '"', ''), 5000), 'everyone')
  returning id into v_post;
  insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values (v_post, 'member', q.reviewer_id) on conflict do nothing;
  update horsegpt.review_post_requests set status = 'approved', answered_at = now(), post_id = v_post where review_id = p_review;
  perform horsegpt.notify(q.seller_id, 'mentions', 'review_share_ok', 'Your review post is up', null, '/feed/' || v_post, q.reviewer_id, 'post', v_post);
  return v_post;
end $$;
alter function horsegpt.review_share_answer(uuid, boolean) owner to postgres;
revoke all on function horsegpt.review_share_answer(uuid, boolean) from public, anon;
grant execute on function horsegpt.review_share_answer(uuid, boolean) to authenticated;

-- Requests waiting on me, with the review text and who asked.
create function horsegpt.my_review_requests()
  returns table (review_id uuid, seller_id uuid, seller_name text, rating integer, body text, asked_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  select q.review_id, q.seller_id, horsegpt.display_name(q.seller_id), r.rating, r.body, q.asked_at
  from horsegpt.review_post_requests q join horsegpt.seller_reviews r on r.id = q.review_id
  where q.reviewer_id = (select auth.uid()) and q.status = 'pending'
  order by q.asked_at desc;
$$;
alter function horsegpt.my_review_requests() owner to postgres;
revoke all on function horsegpt.my_review_requests() from public, anon;
grant execute on function horsegpt.my_review_requests() to authenticated;
