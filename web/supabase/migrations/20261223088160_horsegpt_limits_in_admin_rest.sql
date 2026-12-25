-- The rest of the functions that held a fixed limit read it from Admin settings. The settings themselves are in the file before this one.

CREATE OR REPLACE FUNCTION horsegpt.learn_question_add(p_course uuid, p_prompt text, p_choices text[], p_answer integer, p_explanation text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_quiz uuid; v_id uuid; v_pos int; v_title text;
begin
  if not horsegpt.learn_course_editable(p_course) then raise exception 'HG_NOT_YOURS: only the course author can add questions' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.learn_quiz_questions qq join horsegpt.learn_quizzes q on q.id = qq.quiz_id
       join horsegpt.learn_courses c on c.id = q.course_id
       where c.author_id = (select auth.uid()) and qq.created_at > now() - interval '1 day') >= horsegpt.setting_int('quiz_questions_per_day', 100) then
    raise exception 'HG_RATE_LIMIT: % questions a day; try again tomorrow', horsegpt.setting_int('quiz_questions_per_day', 100) using errcode = '54000';
  end if;
  select q.id into v_quiz from horsegpt.learn_quizzes q where q.course_id = p_course;
  if v_quiz is null then
    select c.title into v_title from horsegpt.learn_courses c where c.id = p_course;
    insert into horsegpt.learn_quizzes (course_id, kind, title) values (p_course, 'course', left('Quiz: ' || v_title, 120))
    returning id into v_quiz;
  end if;
  select coalesce(max(qq.position), 0) + 1 into v_pos from horsegpt.learn_quiz_questions qq where qq.quiz_id = v_quiz;
  if v_pos > horsegpt.setting_int('questions_per_quiz_max', 20) then raise exception 'HG_QUESTION_LIMIT: a quiz can have up to % questions', horsegpt.setting_int('questions_per_quiz_max', 20) using errcode = '54000'; end if;
  insert into horsegpt.learn_quiz_questions (quiz_id, position, prompt, choices, answer, explanation)
  values (v_quiz, v_pos, btrim(p_prompt), (select array_agg(btrim(c) order by o) from unnest(p_choices) with ordinality u(c, o)),
          p_answer, coalesce(btrim(p_explanation), ''))
  returning id into v_id;
  if not horsegpt.is_admin() then
    update horsegpt.learn_courses set status = 'submitted' where id = p_course and status = 'published';
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.learn_quiz_submit(p_quiz uuid, p_answers integer[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_total int; v_score int; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  if not horsegpt.learn_quiz_visible(p_quiz) then raise exception 'HG_NOT_FOUND: that quiz is not available' using errcode = '42501'; end if;
  if coalesce(cardinality(p_answers), 0) > 30 then raise exception 'Too many answers' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.learn_quiz_attempts a where a.user_id = v_uid and a.created_at > now() - interval '1 day') >= horsegpt.setting_int('quiz_tries_per_day', 300) then
    raise exception 'HG_RATE_LIMIT: % quiz tries a day; try again tomorrow', horsegpt.setting_int('quiz_tries_per_day', 300) using errcode = '54000';
  end if;
  select count(*)::int, count(*) filter (where p_answers[q.n] = q.answer)::int into v_total, v_score
  from (select qq.answer, row_number() over (order by qq.position) as n
        from horsegpt.learn_quiz_questions qq where qq.quiz_id = p_quiz) q;
  if v_total = 0 then raise exception 'HG_EMPTY_QUIZ: this quiz has no questions yet' using errcode = '22023'; end if;
  insert into horsegpt.learn_quiz_attempts (user_id, quiz_id, score, total, answers)
  values (v_uid, p_quiz, v_score, v_total,
          (select coalesce(array_agg(coalesce(p_answers[i], -1)::smallint order by i), '{}')
           from generate_series(1, v_total) i))
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.learn_voice_send(p_rider_no bigint, p_title text, p_path text, p_seconds integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_rider uuid; v_rule text; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  select a.user_id into v_rider from horsegpt.accounts a where a.member_no = p_rider_no;
  if v_rider is null then raise exception 'HG_NO_MEMBER: no member has that number' using errcode = '22023'; end if;
  v_rule := horsegpt.dm_can_message(v_rider);
  if v_rule = 'self' then raise exception 'HG_SELF: you cannot send a note to yourself' using errcode = '22023'; end if;
  -- a linked parent can't play voice notes yet, so an adult who isn't the parent can't send one to a minor
  if v_rule = 'youth_rule' or (horsegpt.is_minor_account(v_rider) <> horsegpt.is_minor_account(v_uid)
                               and not horsegpt.is_linked_parent(v_uid, v_rider)
                               and not horsegpt.is_linked_parent(v_rider, v_uid)) then
    raise exception 'HG_YOUTH_RULE: riders under 18 get voice notes only from their own parent or friends under 18' using errcode = '42501';
  end if;
  if v_rule <> 'ok' then raise exception 'HG_UNAVAILABLE: that member cannot get notes right now' using errcode = '42501'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> v_uid::text or p_path ~ '\.\.'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'learn-media' and o.name = p_path) then
    raise exception 'HG_FILE: record the note again' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.learn_voice_notes n where n.coach_id = v_uid and n.created_at > now() - interval '1 day') >= horsegpt.setting_int('voice_notes_per_day', 50) then
    raise exception 'HG_RATE_LIMIT: % voice notes a day; try again tomorrow', horsegpt.setting_int('voice_notes_per_day', 50) using errcode = '54000';
  end if;
  insert into horsegpt.learn_voice_notes (coach_id, rider_id, title, file_path, seconds)
  values (v_uid, v_rider, coalesce(nullif(btrim(p_title), ''), 'Voice note'), p_path, p_seconds)
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.listing_contact(p_listing uuid, p_kind text, p_body text, p_offer_cents bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid()); v_l horsegpt.listings%rowtype; v_thread uuid; v_id uuid; v_text text;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_l from horsegpt.listings l where l.id = p_listing;
  if not found or not horsegpt.can_view_listing(p_listing) or v_l.status <> 'active' or v_l.expires_at <= now() then
    raise exception 'HG_NOT_FOUND: this ad is not open' using errcode = '22023';
  end if;
  if v_l.seller_id = v_me or horsegpt.listing_is_mine(p_listing) then
    raise exception 'HG_OWN_LISTING: this is your own ad' using errcode = '22023';
  end if;
  if horsegpt.blocked_either(v_l.seller_id) then
    raise exception 'HG_DM_NOT_ALLOWED: unavailable' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('question', 'trial', 'offer', 'visit') then
    raise exception 'HG_BAD_KIND: pick question, trial, offer or visit' using errcode = '22023';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'HG_BAD_BODY: write a message (up to 2000 characters)' using errcode = '22023';
  end if;
  if p_kind = 'offer' and (p_offer_cents is null or p_offer_cents < 1 or p_offer_cents > 10000000000) then
    raise exception 'HG_BAD_OFFER: enter your offer' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.listing_inquiries i where i.buyer_id = v_me and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('seller_messages_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % messages to sellers a day; try again tomorrow', horsegpt.setting_int('seller_messages_per_day', 20) using errcode = '54000';
  end if;
  v_thread := horsegpt.dm_open(v_l.seller_id);   -- raises HG_DM_NOT_ALLOWED (blocked, youth rule, unavailable)
  v_text := case p_kind when 'question' then 'Question' when 'trial' then 'Trial request' when 'offer' then 'Offer'
                        else 'Visit request' end
            || ' about your ad "' || v_l.title || '"'
            || case when p_kind = 'offer' then ': $' || to_char(p_offer_cents / 100.0, 'FM999,999,999,990.00') else '' end
            || chr(10) || chr(10) || v_body;
  perform horsegpt.dm_send(v_thread, left(v_text, 4000), '[]'::jsonb,
    case when v_l.animal_id is not null then jsonb_build_object('kind', 'animal', 'id', v_l.animal_id) end);
  insert into horsegpt.listing_inquiries (listing_id, buyer_id, kind, body, offer_cents, dm_thread_id)
  values (p_listing, v_me, p_kind, v_body, case when p_kind = 'offer' then p_offer_cents end, v_thread)
  returning id into v_id;
  insert into horsegpt.sales_leads (created_by, barn_id, animal_id, buyer_name, buyer_user_id, source, status, listing_ref, notes)
  values (v_l.seller_id, null, v_l.animal_id, left(horsegpt.member_label(v_me, null), 120), v_me, 'HorseGPT market',
          case p_kind when 'offer' then 'offer' when 'visit' then 'visit' when 'trial' then 'visit' else 'new' end,
          p_listing, left(v_body, 2000));
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.meet_choose(p_user uuid, p_choice text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid());
begin
  if p_choice not in ('interested', 'pass') then raise exception 'Unknown choice' using errcode = '22023'; end if;
  if not horsegpt.meet_visible(p_user) or p_user = v_me then
    raise exception 'HG_NOT_FOUND: that card is not here' using errcode = '22023';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.meet_choices c
       where c.chooser = v_me and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('meet_choices_per_day', 200) then
    raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('meet_choices_per_day', 200) using errcode = '54000';
  end if;
  insert into horsegpt.meet_choices (chooser, target, choice) values (v_me, p_user, p_choice)
  on conflict (chooser, target) do update set choice = excluded.choice, created_at = now();
  if p_choice = 'interested' and exists (select 1 from horsegpt.meet_choices c
       where c.chooser = p_user and c.target = v_me and c.choice = 'interested') then
    perform horsegpt.notify(p_user, 'messages', 'meet_match', 'You have a new match in Meet', null, '/meet?show=matches', v_me, 'member', v_me);
    perform horsegpt.notify(v_me, 'messages', 'meet_match', 'You have a new match in Meet', null, '/meet?show=matches', p_user, 'member', p_user);
    return 'match';
  end if;
  return 'saved';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.memory_add(p_body text, p_source_conversation uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not coalesce((select s.memory_on from horsegpt_lockbox.user_settings s where s.link_id = v_link), true) then
    raise exception 'HG_MEMORY_OFF: memory is switched off' using errcode = '22023';
  end if;
  if p_source_conversation is not null and not exists (
      select 1 from horsegpt_lockbox.conversations c
      where c.id = p_source_conversation and c.link_id = v_link and not c.is_temporary) then
    raise exception 'HG_NOT_SAVED: temporary or unknown chats are not remembered' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt_lockbox.memory_items m where m.link_id = v_link) >= horsegpt.setting_int('ai_memories_max', 200) then
    raise exception 'HG_MEMORY_FULL: % notes at most; delete some first', horsegpt.setting_int('ai_memories_max', 200) using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.memory_items (link_id, body, source_conversation)
  values (v_link, btrim(p_body), p_source_conversation) returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.on_follow()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_limit int := horsegpt.setting_int('follow_daily_limit', 200);
begin
  if new.source = 'manual' and not horsegpt.is_admin() and (
       select count(*) from horsegpt.follows f where f.follower = new.follower and f.source = 'manual'
         and f.created_at > now() - interval '1 day') >= v_limit then
    raise exception 'HG_RATE_LIMIT: % follows a day; try again tomorrow', v_limit using errcode = '54000';
  end if;
  if new.target_kind = 'member' and not new.is_private and new.source = 'manual' then
    perform horsegpt.notify(new.target_id, 'follows', 'new_follower', 'You have a new follower', null,
                            '/members/' || horsegpt.member_no_of(new.follower), new.follower, 'member', new.follower);
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_hidden_and_limits()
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
      v_limit := case when tg_table_name = 'profiles' then horsegpt.setting_int('new_pages_per_day', 20) else horsegpt.setting_int('new_horses_per_day', 50) end;
      if tg_table_name = 'profiles' then
        select count(*) into v_count from horsegpt.profiles p
        where p.owner_id = new.owner_id and p.created_at > now() - interval '1 day';
      else
        select count(*) into v_count from horsegpt.animals a
        where a.owner_id = new.owner_id and a.created_at > now() - interval '1 day';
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

CREATE OR REPLACE FUNCTION horsegpt.place_bid(p_lot uuid, p_amount_cents bigint, p_max_cents bigint DEFAULT NULL::bigint)
 RETURNS TABLE(current_cents bigint, you_lead boolean, ends_at timestamp with time zone, reserve_met boolean, bid_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  v_lot horsegpt.auction_lots%rowtype; v_a horsegpt.auctions%rowtype; v_seller uuid;
  v_lead horsegpt_lockbox.auction_leaders%rowtype; v_max bigint; v_min bigint; v_new bigint; v_no int; v_lead_no int;
  v_added int := 0; v_reserve bigint; v_outbid uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_lot from horsegpt.auction_lots l where l.id = p_lot for update;
  if not found then raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023'; end if;
  select * into v_a from horsegpt.auctions a where a.id = v_lot.auction_id;
  if not horsegpt.can_view_auction(v_a.id) then raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023'; end if;
  select l.seller_id into v_seller from horsegpt.listings l where l.id = v_lot.listing_id;
  if v_a.host_id = v_me or v_seller = v_me or horsegpt.is_auction_host(v_a.id) then
    raise exception 'HG_OWN_LOT: you cannot bid on your own lot' using errcode = '22023';
  end if;
  if horsegpt.blocked_either(v_a.host_id) or horsegpt.blocked_either(v_seller) then
    raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023';
  end if;
  if v_a.status <> 'live' or now() < v_a.starts_at then
    raise exception 'HG_AUCTION_NOT_OPEN: bidding has not started' using errcode = '22023';
  end if;
  if v_lot.status <> 'open' or now() >= v_lot.ends_at then
    raise exception 'HG_LOT_CLOSED: bidding on this lot has ended' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.auction_bids b where b.bidder_id = v_me and not b.is_proxy
      and b.created_at > now() - interval '1 hour') >= horsegpt.setting_int('bids_per_hour', 60) then
    raise exception 'HG_RATE_LIMIT: % bids an hour; try again soon', horsegpt.setting_int('bids_per_hour', 60) using errcode = '54000';
  end if;
  v_min := case when v_lot.bid_count = 0 then v_lot.opening_cents else v_lot.current_cents + v_lot.increment_cents end;
  if p_amount_cents is null or p_amount_cents > 10000000000 then
    raise exception 'HG_BAD_AMOUNT: enter a bid' using errcode = '22023';
  end if;
  v_max := greatest(coalesce(p_max_cents, p_amount_cents), p_amount_cents);
  if v_max > 10000000000 then raise exception 'HG_BAD_AMOUNT: that maximum is too high' using errcode = '22023'; end if;

  -- bidder numbers per sale ("Bidder 3"); one lock per sale so numbers never repeat
  perform pg_advisory_xact_lock(hashtextextended('horsegpt.auction.' || v_a.id::text, 0));
  select b.bidder_no into v_no from horsegpt_lockbox.auction_bidders b where b.auction_id = v_a.id and b.bidder_id = v_me;
  if v_no is null then
    select coalesce(max(b.bidder_no), 0) + 1 into v_no from horsegpt_lockbox.auction_bidders b where b.auction_id = v_a.id;
    insert into horsegpt_lockbox.auction_bidders (auction_id, bidder_id, bidder_no) values (v_a.id, v_me, v_no);
  end if;

  select * into v_lead from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot;
  if found and v_lead.bidder_id = v_me then
    -- already winning: only the maximum can go up (the price does not rise against yourself)
    if v_max <= v_lead.max_cents then
      raise exception 'HG_BID_TOO_LOW: you already lead with a higher maximum' using errcode = '22023';
    end if;
    update horsegpt_lockbox.auction_leaders set max_cents = v_max where lot_id = p_lot;
    insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents, is_proxy)
    values (p_lot, v_me, v_no, v_lot.current_cents, v_max, true);
    v_new := v_lot.current_cents;
  else
    if p_amount_cents < v_min then
      raise exception 'HG_BID_TOO_LOW: the lowest bid now is %', v_min using errcode = '22023';
    end if;
    if not found then
      v_new := p_amount_cents;
      insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
      values (p_lot, v_me, v_no, v_new, v_max);
      v_added := 1;
      insert into horsegpt_lockbox.auction_leaders (lot_id, bidder_id, max_cents) values (p_lot, v_me, v_max);
    else
      select b.bidder_no into v_lead_no from horsegpt_lockbox.auction_bidders b
       where b.auction_id = v_a.id and b.bidder_id = v_lead.bidder_id;
      if v_max > v_lead.max_cents then
        -- the old leader's proxy bids up to their maximum, then this bid takes the lead one step above it
        if v_lead.max_cents > v_lot.current_cents then
          insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, is_proxy)
          values (p_lot, v_lead.bidder_id, v_lead_no, v_lead.max_cents, true);
          v_added := v_added + 1;
        end if;
        v_new := greatest(p_amount_cents, least(v_max, v_lead.max_cents + v_lot.increment_cents));
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
        values (p_lot, v_me, v_no, v_new, v_max);
        v_added := v_added + 1;
        v_outbid := v_lead.bidder_id;
        update horsegpt_lockbox.auction_leaders set bidder_id = v_me, max_cents = v_max where lot_id = p_lot;
      else
        -- the leader's maximum covers this bid: their proxy answers (ties go to the earlier bidder)
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
        values (p_lot, v_me, v_no, p_amount_cents, v_max);
        v_added := v_added + 1;
        v_new := least(v_lead.max_cents, v_max + v_lot.increment_cents);
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, is_proxy)
        values (p_lot, v_lead.bidder_id, v_lead_no, v_new, true);
        v_added := v_added + 1;
      end if;
    end if;
  end if;

  -- a hidden reserve: once the leader's maximum reaches it, the price jumps to the reserve (as at a live sale)
  select r.reserve_cents into v_reserve from horsegpt_lockbox.auction_reserves r where r.lot_id = p_lot;
  if v_reserve is not null and v_new < v_reserve
     and (select ld.max_cents from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot) >= v_reserve then
    v_new := v_reserve;
  end if;

  perform set_config('horsegpt.allow_auction_system', 'on', true);
  update horsegpt.auction_lots l
     set current_cents = v_new, bid_count = l.bid_count + v_added,
         ends_at = case when l.ends_at - now() < interval '2 minutes' then now() + interval '2 minutes' else l.ends_at end
   where l.id = p_lot
  returning * into v_lot;
  if v_lot.ends_at > v_a.ends_at then
    update horsegpt.auctions set ends_at = v_lot.ends_at where id = v_a.id;
  end if;
  perform set_config('horsegpt.allow_auction_system', 'off', true);

  if v_outbid is not null then
    perform horsegpt.notify(v_outbid, 'messages', 'auction_outbid', 'You were outbid', v_a.title,
                            '/auctions/' || v_a.id, null, 'auction_lot', p_lot);
  end if;
  return query select v_lot.current_cents,
    (select ld.bidder_id = v_me from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot),
    v_lot.ends_at, v_reserve is null or v_lot.current_cents >= v_reserve, v_lot.bid_count;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.project_create(p_name text, p_instructions text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt_lockbox.projects p where p.link_id = v_link) >= horsegpt.setting_int('chat_projects_max', 200) then
    raise exception 'HG_PROJECT_LIMIT: % projects at most', horsegpt.setting_int('chat_projects_max', 200) using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.projects (link_id, name, instructions)
  values (v_link, btrim(p_name), nullif(btrim(coalesce(p_instructions, '')), ''))
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.record_vote(p_fix uuid, p_vote text, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); f horsegpt.data_fixes%rowtype; v_rights smallint; v_animal uuid; v_new boolean;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.data_fixes where id = p_fix;
  if not found or f.status <> 'open' then raise exception 'HG_NOT_OPEN: this claim is not open' using errcode = '22023'; end if;
  if f.reporter = v_me then raise exception 'HG_OWN_CLAIM: you cannot vote on your own claim' using errcode = '42501'; end if;
  v_rights := horsegpt._record_rights(v_me);
  if v_rights < 2 then
    raise exception 'HG_NOT_YET: voting opens after 14 days and 10 accepted uploads or fixes' using errcode = '42501';
  end if;
  v_animal := horsegpt.data_fix_animal(f.target_kind, f.target_id);
  if v_animal is not null and (horsegpt.can_edit_animal(v_animal) or horsegpt.has_animal_tie(v_animal)) then
    raise exception 'HG_RECUSED: you hold a role on this horse' using errcode = '42501';
  end if;
  if v_animal is not null and not horsegpt.can_view_animal(v_animal) then
    raise exception 'HG_NOT_FOUND' using errcode = '22023';
  end if;
  if p_vote not in ('agree', 'disagree', 'cant_tell') then raise exception 'HG_BAD_VOTE: agree, disagree or cant_tell' using errcode = '22023'; end if;
  if p_vote = 'disagree' and nullif(btrim(coalesce(p_note, '')), '') is null then
    raise exception 'HG_NOTE_NEEDED: say why you disagree' using errcode = '22023';
  end if;
  if v_rights < 4 and (select count(*) from horsegpt.record_votes v where v.voter = v_me and v.updated_at > now() - interval '1 day') >= horsegpt.setting_int('record_votes_per_day', 30) then
    raise exception 'HG_RATE_LIMIT: % votes a day', horsegpt.setting_int('record_votes_per_day', 30) using errcode = '54000';
  end if;
  v_new := not exists (select 1 from horsegpt.record_votes v where v.fix_id = p_fix and v.voter = v_me);
  insert into horsegpt.record_votes (fix_id, voter, vote, note, weight)
  values (p_fix, v_me, p_vote, nullif(left(btrim(coalesce(p_note, '')), 500), ''), case when v_rights >= 3 then 2 else 1 end)
  on conflict (fix_id, voter) do update set vote = excluded.vote, note = excluded.note, weight = excluded.weight, updated_at = now();
  if v_new then
    insert into horsegpt.data_fix_events (fix_id, action) values (p_fix, 'vote');
    insert into horsegpt.record_reputation (user_id, votes) values (v_me, 1)
    on conflict (user_id) do update set votes = horsegpt.record_reputation.votes + 1, updated_at = now();
  end if;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.rehoming_enquire(p_listing uuid, p_message text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_l horsegpt.rehoming_listings; v_id uuid; v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_l from horsegpt.rehoming_listings l where l.id = p_listing;
  if not found or horsegpt.blocked_either(v_l.owner_id) then raise exception 'HG_NOT_FOUND: no such horse' using errcode = '22023'; end if;
  if v_l.owner_id = v_me then raise exception 'HG_OWN_ITEM: this is your own listing' using errcode = '22023'; end if;
  if v_l.status = 'adopted' then raise exception 'HG_CLOSED: this horse has a home' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_message, ''))) < 1 then raise exception 'HG_NOTE: write a short message' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.rehoming_enquiries e where e.sender_id = v_me and e.created_at > now() - interval '1 day') >= horsegpt.setting_int('rehoming_messages_per_day', 30) then
    raise exception 'HG_LIMIT: % a day', horsegpt.setting_int('rehoming_messages_per_day', 30) using errcode = '54000';
  end if;
  insert into horsegpt.rehoming_enquiries (listing_id, message) values (p_listing, left(btrim(p_message), 1500))
  on conflict (listing_id, sender_id) do update set message = excluded.message
  returning id into v_id;
  perform horsegpt.notify(v_l.owner_id, 'messages', 'rehoming_enquiry', 'Someone asked about ' || v_l.horse_name,
    left(btrim(p_message), 200), '/community/rescue/' || v_l.id, v_me, 'rehoming', v_l.id);
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.service_share_invite(p_code text, p_email text)
 RETURNS TABLE(status text, invite_id uuid, invite_code text, email text, inviter_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_sharer uuid; v_id uuid; v_code text;
begin
  select s.user_id into v_sharer from horsegpt.invite_share_links s
  where s.code = p_code and s.disabled_at is null and horsegpt.account_active(s.user_id);
  if v_sharer is null then return query select 'unknown'::text, null::uuid, null::text, null::text, null::text; return; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    return query select 'bad_email'::text, null::uuid, null::text, null::text, null::text; return;
  end if;
  if exists (select 1 from horsegpt.accounts a join auth.users u on u.id = a.user_id where lower(u.email) = v_email) then
    return query select 'member'::text, null::uuid, null::text, null::text, null::text; return;
  end if;
  if (select count(*) from horsegpt.invite_links i where i.created_by = v_sharer and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('service_share_invites_per_day', 25)
     and not exists (select 1 from horsegpt.admins ad where ad.user_id = v_sharer) then
    return query select 'limit'::text, null::uuid, null::text, null::text, null::text; return;
  end if;
  -- same email asked again on the same link while a live invite exists: reuse it
  select i.id, i.code into v_id, v_code from horsegpt.invite_links i
  where i.created_by = v_sharer and i.invitee_email_hash = horsegpt.email_hash(v_email)
    and horsegpt.invite_status(i.code) = 'ok' limit 1;
  if v_id is null then
    insert into horsegpt.invite_links (created_by, label, invitee_email_hash, channel)
    values (v_sharer, 'Share link', horsegpt.email_hash(v_email), 'share') returning id, code into v_id, v_code;
    insert into horsegpt_lockbox.invite_contacts (invite_id, email) values (v_id, v_email);
    update horsegpt.invite_share_links set invites_made = invites_made + 1 where user_id = v_sharer;
  end if;
  return query select 'ok'::text, v_id, v_code, v_email,
    (select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt.accounts a where a.user_id = v_sharer);
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.share_create(p_conversation uuid, p_message uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, token text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare v_link uuid := horsegpt_lockbox.my_link(); v_conv horsegpt_lockbox.conversations%rowtype;
        v_snap jsonb; v_at timestamptz; v_id uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_conv from horsegpt_lockbox.conversations c where c.id = p_conversation and c.link_id = v_link;
  if not found then raise exception 'Chat not found' using errcode = '42501'; end if;
  if v_conv.is_temporary then
    raise exception 'HG_TEMPORARY: temporary chats cannot be shared' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt_lockbox.shared_links s where s.link_id = v_link and s.created_at > now() - interval '1 day') >= horsegpt.setting_int('chat_links_per_day', 50) then
    raise exception 'HG_SHARE_LIMIT: % share links a day', horsegpt.setting_int('chat_links_per_day', 50) using errcode = '54000';
  end if;
  if p_message is null then
    select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'citations', m.citations) order by m.created_at)
      into v_snap from horsegpt_lockbox.messages m where m.conversation_id = p_conversation;
  else
    select m.created_at into v_at from horsegpt_lockbox.messages m
     where m.id = p_message and m.conversation_id = p_conversation and m.role = 'assistant';
    if v_at is null then raise exception 'HG_NOT_FOUND: answer not found' using errcode = '22023'; end if;
    select jsonb_agg(x.o order by x.at) into v_snap from (
      (select m.created_at as at, jsonb_build_object('role', m.role, 'content', m.content, 'citations', m.citations) as o
         from horsegpt_lockbox.messages m
        where m.conversation_id = p_conversation and m.role = 'user' and m.created_at <= v_at
        order by m.created_at desc limit 1)
      union all
      (select m.created_at, jsonb_build_object('role', m.role, 'content', m.content, 'citations', m.citations)
         from horsegpt_lockbox.messages m where m.id = p_message)) x;
  end if;
  if v_snap is null then raise exception 'HG_EMPTY: nothing to share yet' using errcode = '22023'; end if;
  insert into horsegpt_lockbox.shared_links (link_id, conversation_id, message_id, kind, title, snapshot)
  values (v_link, p_conversation, p_message, case when p_message is null then 'chat' else 'answer' end, v_conv.title, v_snap)
  returning shared_links.id into v_id;
  return query select s.id, s.token from horsegpt_lockbox.shared_links s where s.id = v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.sport_result_submit(p_discipline text, p_event text, p_date date, p_location text, p_class text, p_place integer, p_horse text, p_rider text, p_extra_person text, p_score text, p_money numeric, p_source_url text, p_source_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := auth.uid(); v_id uuid; v_url text := nullif(btrim(coalesce(p_source_url, '')), '');
        v_note text := nullif(btrim(coalesce(p_source_note, '')), '');
begin
  if v_me is null or not exists (select 1 from horsegpt.accounts a where a.user_id = v_me and a.status = 'active') then
    raise exception 'HG_NOT_MEMBER' using errcode = '42501';
  end if;
  if v_url is null and char_length(coalesce(v_note, '')) < 5 then
    raise exception 'HG_NEED_SOURCE: say where this result comes from (a link, or the program or paper it was printed in)' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.sport_result_uploads u where u.submitted_by = v_me and u.created_at > now() - interval '1 day') >= horsegpt.setting_int('typed_results_per_day', 50) then
    raise exception 'HG_LIMIT: % results a day; add the rest tomorrow', horsegpt.setting_int('typed_results_per_day', 50) using errcode = '54000';
  end if;
  if exists (select 1 from horsegpt.sport_result_uploads u where u.discipline_id = p_discipline and u.event_date = p_date
               and lower(u.event_name) = lower(btrim(p_event)) and lower(u.horse_name) = lower(btrim(p_horse))
               and coalesce(lower(u.class_name), '') = coalesce(lower(nullif(btrim(p_class), '')), '')
               and u.status <> 'rejected') then
    raise exception 'HG_DUPLICATE: this horse already has a result in this class at this event' using errcode = '23505';
  end if;
  insert into horsegpt.sport_result_uploads (discipline_id, event_name, event_date, location, class_name, place, horse_name,
    rider_name, extra_person, score_text, money, source_url, source_note, trust_level, submitted_by)
  values (p_discipline, btrim(p_event), p_date, nullif(btrim(coalesce(p_location, '')), ''), nullif(btrim(coalesce(p_class, '')), ''),
    p_place, btrim(p_horse), nullif(btrim(coalesce(p_rider, '')), ''), nullif(btrim(coalesce(p_extra_person, '')), ''),
    nullif(btrim(coalesce(p_score, '')), ''), p_money, v_url, v_note, case when v_url is not null then 4 else 5 end, v_me)
  returning id into v_id;
  insert into horsegpt.sport_result_upload_log (upload_id, actor, action, evidence_url) values (v_id, v_me, 'submitted', v_url);
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.stallion_booking_request(p_stallion uuid, p_mare_animal uuid DEFAULT NULL::uuid, p_mare_name text DEFAULT NULL::text, p_mare_registry_id text DEFAULT NULL::text, p_method text DEFAULT NULL::text, p_season_year integer DEFAULT NULL::integer, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_name text; v_methods text[]; v_mare text; v_id uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.owner_id, a.name, sd.methods into v_owner, v_name, v_methods
  from horsegpt.stallion_details sd join horsegpt.animals a on a.id = sd.animal_id
  where sd.animal_id = p_stallion and sd.accepting_bookings and a.visibility = 'members' and a.hidden_at is null
    and horsegpt.account_active(a.owner_id) and not horsegpt.blocked_either(a.owner_id);
  if v_owner is null then raise exception 'HG_NOT_FOUND: this stallion is not taking bookings' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_OWN_STALLION: add bookings to your own stallion from his page' using errcode = '22023'; end if;
  if p_mare_animal is not null then
    if not horsegpt.can_edit_animal(p_mare_animal) then
      raise exception 'HG_NOT_FOUND: mare not found' using errcode = '42501';
    end if;
    select a.name into v_mare from horsegpt.animals a where a.id = p_mare_animal;
  else
    v_mare := nullif(left(btrim(coalesce(p_mare_name, '')), 120), '');
    if v_mare is null then raise exception 'HG_BAD_MARE: pick your mare or type her name' using errcode = '22023'; end if;
  end if;
  if p_method is not null and (p_method not in ('live_cover', 'fresh_cooled', 'frozen', 'ai_on_farm', 'embryo_transfer', 'icsi')
       or (cardinality(v_methods) > 0 and not p_method = any (v_methods))) then
    raise exception 'HG_BAD_METHOD: this stallion does not offer that method' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.breedings b where b.created_by = v_me and b.created_at > now() - interval '1 day') >= horsegpt.setting_int('stallion_bookings_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % booking requests a day; try again tomorrow', horsegpt.setting_int('stallion_bookings_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.breedings (season_year, mare_animal_id, mare_registry_id, mare_name, stallion_animal_id, stallion_name,
    method, status, notes, created_by)
  values (coalesce(p_season_year, extract(year from now())::int), p_mare_animal,
          nullif(left(btrim(coalesce(p_mare_registry_id, '')), 80), ''), v_mare, p_stallion, v_name, p_method, 'booked',
          nullif(left(btrim(coalesce(p_note, '')), 2000), ''), v_me)
  returning id into v_id;
  perform horsegpt.notify(v_owner, 'messages', 'breeding_request', 'New breeding request for ' || v_name,
                          coalesce(v_mare, 'A mare'), '/breeding/stallion/' || p_stallion, v_me, 'breeding', v_id);
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.support_ticket_create(p_topic text, p_subject text, p_body text, p_error_id text DEFAULT NULL::text, p_page_url text DEFAULT NULL::text, p_screenshot_path text DEFAULT NULL::text, p_conversation uuid DEFAULT NULL::uuid, p_about_child boolean DEFAULT false)
 RETURNS TABLE(id uuid, ticket_no bigint, due_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.support_tickets t where t.user_id = v_me and t.created_at > now() - interval '1 day') >= horsegpt.setting_int('support_questions_per_day', 10) then
    raise exception 'HG_TICKET_LIMIT: % messages to support a day; email support@horsegpt.com', horsegpt.setting_int('support_questions_per_day', 10) using errcode = '54000';
  end if;
  insert into horsegpt.support_tickets (user_id, topic, subject, via, error_id, page_url, screenshot_path, conversation_id,
                                        about_child, due_at)
  values (v_me, p_topic, btrim(p_subject), case when p_conversation is null then 'app' else 'chat' end,
          nullif(btrim(coalesce(p_error_id, '')), ''), nullif(btrim(coalesce(p_page_url, '')), ''),
          nullif(btrim(coalesce(p_screenshot_path, '')), ''), p_conversation, coalesce(p_about_child, false),
          horsegpt.add_business_days(now(), 2))
  returning support_tickets.id into v_id;
  insert into horsegpt.support_messages (ticket_id, author_id, body) values (v_id, v_me, btrim(p_body));
  return query select t.id, t.ticket_no, t.due_at from horsegpt.support_tickets t where t.id = v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.team_request_join(p_profile uuid, p_role text, p_asked_as text DEFAULT NULL::text, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); p horsegpt.profiles%rowtype; v_id uuid; v_name text; a record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_role not in ('admin', 'staff', 'client', 'vet', 'viewer') then raise exception 'HG_BAD_ROLE' using errcode = '22023'; end if;
  select * into p from horsegpt.profiles where id = p_profile;
  if not found or p.hidden_at is not null or p.kind not in ('farm', 'business', 'trainer', 'producer', 'organization', 'event')
     or horsegpt.blocked_either(p.owner_id) then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  if p.owner_id = v_me or exists (select 1 from horsegpt.org_members m where m.profile_id = p_profile and m.user_id = v_me) then
    raise exception 'HG_ALREADY: you are already on this team' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.team_join_requests r where r.user_id = v_me and r.created_at > now() - interval '1 day') >= horsegpt.setting_int('team_join_requests_per_day', 20) then
    raise exception 'HG_TOO_MANY: try again tomorrow' using errcode = '22023';
  end if;
  update horsegpt.team_join_requests r
     set role = p_role, asked_as = nullif(left(btrim(coalesce(p_asked_as, '')), 40), ''), note = nullif(left(btrim(coalesce(p_note, '')), 300), '')
   where r.profile_id = p_profile and r.user_id = v_me and r.status = 'pending'
  returning r.id into v_id;
  if v_id is not null then return v_id; end if;
  insert into horsegpt.team_join_requests (profile_id, user_id, role, asked_as, note)
  values (p_profile, v_me, p_role, nullif(left(btrim(coalesce(p_asked_as, '')), 40), ''), nullif(left(btrim(coalesce(p_note, '')), 300), ''))
  returning id into v_id;
  v_name := horsegpt.display_name(v_me);
  for a in select p.owner_id as uid union select m.user_id from horsegpt.org_members m
            where m.profile_id = p_profile and m.status = 'active' and m.role = 'admin' loop
    perform horsegpt.notify(a.uid, 'account', 'team_request', v_name || ' asked to join ' || p.name,
                            nullif(left(btrim(coalesce(p_note, '')), 300), ''), '/needs-you', v_me, 'profile', p_profile);
  end loop;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.claim_page(p_page uuid, p_proof text, p_note text DEFAULT NULL::text)
 RETURNS TABLE(claim_id uuid, website_code text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_page horsegpt.profiles%rowtype; v_id uuid; v_code text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.page_claims c
       where c.claimant = v_me and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('page_claims_per_day', 5) then
    raise exception 'HG_CLAIM_LIMIT: % claims a day; try again tomorrow', horsegpt.setting_int('page_claims_per_day', 5) using errcode = '54000';
  end if;
  select * into v_page from horsegpt.profiles p where p.id = p_page;
  if not found or v_page.visibility = 'private' or v_page.hidden_at is not null then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  if v_page.claim_status not in ('unclaimed', 'pending') then
    raise exception 'HG_ALREADY_CLAIMED: this page already has an owner; contact support' using errcode = '22023';
  end if;
  if p_proof not in ('domain_email', 'public_phone', 'website_code', 'record_match', 'this_is_me') then
    raise exception 'HG_BAD_PROOF: pick how you will prove it' using errcode = '22023';
  end if;
  if p_proof = 'website_code' then
    if v_page.website is null then
      raise exception 'HG_NO_WEBSITE: this page has no website; pick another proof' using errcode = '22023';
    end if;
    v_code := 'horsegpt-verify-' || encode(extensions.gen_random_bytes(10), 'hex');
  end if;
  insert into horsegpt.page_claims (page_id, claimant, proof_kind, proof_note, website_code)
  values (p_page, v_me, p_proof, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), v_code)
  on conflict (page_id, claimant) where status = 'pending' do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'HG_CLAIM_OPEN: you already have a claim waiting on this page' using errcode = '23505';
  end if;
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  update horsegpt.profiles set claim_status = 'pending' where id = p_page and claim_status = 'unclaimed';
  perform set_config('horsegpt.allow_page_admin', 'off', true);
  return query select v_id, v_code;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.service_directory_claim(p_user uuid, p_page uuid, p_phone_matched boolean, p_numbers_on_file integer, p_code text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_page horsegpt.profiles%rowtype; v_claim uuid; v_phone_ok boolean; v_invite uuid; v_note text;
begin
  if p_user is null or not exists (select 1 from horsegpt.accounts a where a.user_id = p_user) then
    raise exception 'HG_NOT_MEMBER' using errcode = '42501';
  end if;
  v_phone_ok := exists (select 1 from auth.users u where u.id = p_user and u.phone is not null and u.phone_confirmed_at is not null);
  if not v_phone_ok then
    raise exception 'HG_PHONE_NOT_VERIFIED: add and confirm your cell phone first' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.page_claims c where c.claimant = p_user and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('page_claims_per_day', 5) then
    raise exception 'HG_CLAIM_LIMIT: % claims a day; try again tomorrow', horsegpt.setting_int('page_claims_per_day', 5) using errcode = '54000';
  end if;
  select * into v_page from horsegpt.profiles p where p.id = p_page for update;
  if not found or v_page.directory_ref is null or v_page.hidden_at is not null then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  if v_page.claim_status not in ('unclaimed', 'pending') then
    raise exception 'HG_ALREADY_CLAIMED: this business already has an owner; ask to be added instead' using errcode = '22023';
  end if;
  if p_code is not null then
    update horsegpt.directory_claim_invites i set used_at = now(), used_by = p_user
     where i.token_hash = encode(extensions.digest(p_code, 'sha256'), 'hex') and i.listing_id = v_page.directory_ref
       and i.used_at is null and i.expires_at > now()
    returning i.id into v_invite;
  end if;
  v_note := case when p_phone_matched then 'Verified phone matches one of ' || coalesce(p_numbers_on_file, 0) || ' listed number(s)'
                 else 'Verified phone is not a listed number' end
            || case when v_invite is not null then '; came from a claim invite' else '' end;
  insert into horsegpt.page_claims (page_id, claimant, proof_kind, proof_note)
  values (p_page, p_user, 'public_phone', v_note)
  on conflict (page_id, claimant) where status = 'pending' do nothing
  returning id into v_claim;
  if v_claim is null then
    raise exception 'HG_CLAIM_OPEN: you already have a claim waiting on this business' using errcode = '23505';
  end if;
  if coalesce(p_phone_matched, false) and coalesce(p_numbers_on_file, 0) between 1 and 3 then
    perform horsegpt.approve_claim_internal(v_claim, false, null, 'Approved automatically: ' || v_note);
    return 'approved';
  end if;
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  update horsegpt.profiles set claim_status = 'pending' where id = p_page and claim_status = 'unclaimed';
  perform set_config('horsegpt.allow_page_admin', 'off', true);
  return 'pending';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.service_registry_claim(p_user uuid, p_kind text, p_slug text, p_name text, p_role text, p_phone_matched boolean, p_email_matched boolean, p_contacts_on_file integer, p_record_role text, p_member_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_proof text; v_note text; v_auto boolean := false; v_owners integer; o record;
begin
  if p_user is null or not exists (select 1 from horsegpt.accounts a where a.user_id = p_user and a.status = 'active') then
    raise exception 'HG_NOT_MEMBER' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user and u.phone is not null and u.phone_confirmed_at is not null) then
    raise exception 'HG_PHONE_NOT_VERIFIED: add and confirm your cell phone first' using errcode = '42501';
  end if;
  if p_kind not in ('person', 'horse') or coalesce(p_slug, '') !~ '^[a-f0-9]{12}$' then raise exception 'HG_BAD_PAGE' using errcode = '22023'; end if;
  if (p_kind = 'person') <> (p_role = 'self') or p_role not in ('self', 'owner', 'breeder', 'trainer', 'rider') then
    raise exception 'HG_BAD_ROLE' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 200 then raise exception 'HG_BAD_PAGE' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.registry_claims c where c.claimant = p_user and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('registry_claims_per_day', 5) then
    raise exception 'HG_CLAIM_LIMIT: % claims a day; try again tomorrow', horsegpt.setting_int('registry_claims_per_day', 5) using errcode = '54000';
  end if;
  if exists (select 1 from horsegpt.registry_links l where l.kind = p_kind and l.slug = p_slug and l.user_id = p_user
               and l.status = 'active' and l.role = p_role) then
    raise exception 'HG_ALREADY_YOURS' using errcode = '22023';
  end if;
  if p_kind = 'person' and exists (select 1 from horsegpt.registry_links l where l.kind = 'person' and l.slug = p_slug
                                     and l.status = 'active' and l.role = 'self' and l.user_id <> p_user) then
    -- someone already holds it: the claim goes to an admin (it may be a mix-up of two people with one name)
    v_owners := 1;
  else
    select count(*) into v_owners from horsegpt.registry_links l where l.kind = p_kind and l.slug = p_slug
      and l.status = 'active' and l.role in ('self', 'owner');
  end if;

  v_proof := case when coalesce(p_phone_matched, false) then 'phone_match'
                  when coalesce(p_email_matched, false) then 'email_match'
                  when p_kind = 'horse' and p_record_role in ('owner', 'breeder', 'stallion_owner') then 'record_match'
                  else 'review' end;
  v_note := case v_proof
      when 'phone_match' then 'Verified phone matches a contact on file (' || coalesce(p_contacts_on_file, 0) || ' on file)'
      when 'email_match' then 'Confirmed email matches a contact on file (' || coalesce(p_contacts_on_file, 0) || ' on file)'
      when 'record_match' then 'Member holds the person page the records list as this horse''s ' || replace(p_record_role, '_', ' ')
      else 'No contact on file matched (' || coalesce(p_contacts_on_file, 0) || ' on file); needs a review' end
    || case when v_owners > 0 then '; page already has ' || v_owners || ' member(s) linked' else '' end;
  v_auto := v_owners = 0 and (
              (v_proof in ('phone_match', 'email_match') and coalesce(p_contacts_on_file, 0) between 1 and 3)
           or (v_proof = 'record_match' and p_role in ('owner', 'breeder')));

  insert into horsegpt.registry_claims (kind, slug, page_name, claimant, role, proof_kind, proof_note, member_note)
  values (p_kind, p_slug, left(btrim(p_name), 200), p_user, p_role, v_proof, v_note,
          nullif(left(btrim(coalesce(p_member_note, '')), 500), ''))
  on conflict (kind, slug, claimant) where status = 'pending' do nothing
  returning id into v_id;
  if v_id is null then raise exception 'HG_CLAIM_OPEN: you already have a claim waiting on this page' using errcode = '23505'; end if;

  if v_auto then
    perform horsegpt.registry_link_internal(v_id, null, 'Approved automatically: ' || v_note);
    return 'approved';
  end if;
  -- tell the members who already hold this horse page: they can say yes or no
  if p_kind = 'horse' then
    for o in select distinct l.user_id from horsegpt.registry_links l where l.kind = 'horse' and l.slug = p_slug
               and l.status = 'active' and l.role = 'owner' and l.user_id <> p_user loop
      perform horsegpt.notify(o.user_id, 'account', 'claim_request', 'A member asked to be added to ' || left(btrim(p_name), 120),
        'Say yes or no on the horse page.', '/horse/' || p_slug, p_user, 'registry_claim', v_id);
    end loop;
  end if;
  return 'pending';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.create_invite(p_email text, p_label text DEFAULT NULL::text, p_channel text DEFAULT 'copy'::text)
 RETURNS TABLE(id uuid, code text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_email text := lower(btrim(p_email)); v_id uuid;
begin
  if not horsegpt.is_member() then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.invite_links i
       where i.created_by = (select auth.uid()) and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('invites_per_day', 25) then
    raise exception 'HG_INVITE_LIMIT: % invites a day; try again tomorrow', horsegpt.setting_int('invites_per_day', 25) using errcode = '54000';
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'HG_BAD_EMAIL: type the email of the person you are inviting' using errcode = '22023';
  end if;
  if horsegpt.is_admin()
     and exists (select 1 from horsegpt.accounts a join auth.users u on u.id = a.user_id where lower(u.email) = v_email) then
    raise exception 'HG_ALREADY_MEMBER: that email already has an account' using errcode = '23505';
  end if;
  insert into horsegpt.invite_links (created_by, label, invitee_email_hash, channel)
  values ((select auth.uid()), nullif(btrim(p_label), ''), horsegpt.email_hash(v_email),
          case when p_channel in ('copy', 'text', 'email', 'qr', 'other') then p_channel else 'other' end)
  returning invite_links.id into v_id;
  insert into horsegpt_lockbox.invite_contacts (invite_id, email) values (v_id, v_email);
  return query select i.id, i.code, i.expires_at from horsegpt.invite_links i where i.id = v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.create_phone_invite(p_phone text, p_label text DEFAULT NULL::text, p_channel text DEFAULT 'text'::text)
 RETURNS TABLE(id uuid, code text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_phone text := horsegpt.phone_e164(p_phone); v_id uuid;
begin
  if not horsegpt.is_member() then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.invite_links i
       where i.created_by = (select auth.uid()) and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('invites_per_day', 25) then
    raise exception 'HG_INVITE_LIMIT: % invites a day; try again tomorrow', horsegpt.setting_int('invites_per_day', 25) using errcode = '54000';
  end if;
  if not horsegpt.phone_valid(p_phone) then
    raise exception 'HG_BAD_PHONE: type the cell number of the person you are inviting, with area code' using errcode = '22023';
  end if;
  if horsegpt.is_admin()
     and exists (select 1 from auth.users u where u.phone = substr(v_phone, 2)) then
    raise exception 'HG_ALREADY_MEMBER: that number already has an account' using errcode = '23505';
  end if;
  insert into horsegpt.invite_links (created_by, label, invitee_phone_hash, channel)
  values ((select auth.uid()), nullif(btrim(p_label), ''), horsegpt.phone_hash(v_phone),
          case when p_channel in ('copy', 'text', 'email', 'qr', 'other', 'share') then p_channel else 'other' end)
  returning invite_links.id into v_id;
  insert into horsegpt_lockbox.invite_contacts (invite_id, phone) values (v_id, v_phone);
  return query select i.id, i.code, i.expires_at from horsegpt.invite_links i where i.id = v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.fact_add(p_subject_kind text, p_subject_id uuid, p_field text, p_value text, p_source_kind text DEFAULT 'user'::text, p_source_ref text DEFAULT NULL::text, p_quote text DEFAULT NULL::text, p_confidence numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_source_kind not in ('user', 'web') then
    raise exception 'HG_BAD_SOURCE: members add typed or web facts only' using errcode = '22023';
  end if;
  if p_subject_kind = 'animal' and not exists (select 1 from horsegpt.animals a where a.id = p_subject_id
       and (a.owner_id = (select auth.uid()) or (a.visibility = 'members' and a.hidden_at is null))) then
    raise exception 'HG_NOT_FOUND: that horse was not found' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.facts f where f.created_by = (select auth.uid())
        and f.created_at > now() - interval '1 day' and f.source_kind in ('user', 'web')) >= horsegpt.setting_int('typed_facts_per_day', 500) then
    raise exception 'HG_FACT_LIMIT: % facts a day; try again tomorrow', horsegpt.setting_int('typed_facts_per_day', 500) using errcode = '54000';
  end if;
  insert into horsegpt.facts (subject_kind, subject_id, field, value, source_kind, source_ref, quote, confidence,
                              created_by, confirmed_by, confirmed_at)
  values (p_subject_kind, p_subject_id, lower(btrim(p_field)), btrim(p_value), p_source_kind, p_source_ref,
          left(p_quote, 1000), p_confidence, (select auth.uid()), (select auth.uid()), now())
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.fact_dispute(p_fact uuid, p_reason text, p_evidence_url text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); f horsegpt.known_facts%rowtype; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.known_facts k where k.id = p_fact for update;
  if not found or not (horsegpt.is_admin()
                       or horsegpt.known_fact_visible(f.status, f.subject_kind, f.subject_ref, f.animal_id, f.event_id,
                                                      f.rider_profile_id)) then
    raise exception 'HG_NOT_FOUND: no such fact' using errcode = '22023';
  end if;
  if f.status = 'retired' then raise exception 'HG_NOT_FOUND: no such fact' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'HG_REASON: say why the fact is wrong' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.fact_disputes d where d.fact_id = p_fact and d.opened_by = v_me and d.status = 'open') then
    raise exception 'HG_ALREADY_OPEN: you already have an open dispute on this fact' using errcode = '23505';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.fact_disputes d
       where d.opened_by = v_me and d.created_at > now() - interval '1 day') >= horsegpt.setting_int('record_disputes_per_day', 20) then
    raise exception 'HG_DISPUTE_LIMIT: % disputes a day', horsegpt.setting_int('record_disputes_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.fact_disputes (fact_id, opened_by, reason, evidence_url, fact_status_before)
  values (p_fact, v_me, btrim(p_reason), nullif(btrim(coalesce(p_evidence_url, '')), ''), f.status)
  returning id into v_id;
  if f.status <> 'disputed' then
    perform set_config('horsegpt.fact_reason', 'member dispute ' || v_id::text, true);
    update horsegpt.known_facts k set status = 'disputed' where k.id = p_fact;
    perform set_config('horsegpt.fact_reason', '', true);
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.wiki_challenge(p_fact uuid, p_reason text, p_proposed_value text DEFAULT NULL::text, p_evidence_url text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); f horsegpt.known_facts%rowtype; v_id uuid;
        v_val text := nullif(btrim(coalesce(p_proposed_value, '')), '');
        v_url text := nullif(btrim(coalesce(p_evidence_url, '')), '');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.known_facts k where k.id = p_fact for update;
  if not found or f.status = 'retired'
     or not (horsegpt.is_admin()
             or horsegpt.known_fact_visible(f.status, f.subject_kind, f.subject_ref, f.animal_id, f.event_id, f.rider_profile_id)) then
    raise exception 'HG_NOT_FOUND: no such fact' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'HG_REASON: say why the fact is wrong' using errcode = '22023';
  end if;
  if v_val is not null and lower(v_val) = lower(btrim(f.value)) then
    raise exception 'HG_SAME_VALUE: that is the value we already show' using errcode = '22023';
  end if;
  if v_url is not null and (v_url !~ '^https?://[^ ]+$' or char_length(v_url) > 1000) then
    raise exception 'HG_BAD_URL: the proof link must start with http:// or https://' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.fact_disputes d where d.fact_id = p_fact and d.opened_by = v_me and d.status = 'open') then
    raise exception 'HG_ALREADY_OPEN: you already sent a correction for this fact' using errcode = '23505';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.fact_disputes d
       where d.opened_by = v_me and d.created_at > now() - interval '1 day') >= horsegpt.setting_int('record_disputes_per_day', 20) then
    raise exception 'HG_DISPUTE_LIMIT: % corrections a day', horsegpt.setting_int('record_disputes_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.fact_disputes (fact_id, opened_by, reason, evidence_url, fact_status_before, proposed_value)
  values (p_fact, v_me, left(btrim(p_reason), 1000), v_url, f.status, left(v_val, 1000))
  returning id into v_id;
  -- A higher-level source is not marked disputed by a member's word alone: it needs a proof link.
  if f.status <> 'disputed' and (f.trust_level <= 3 or v_url is not null) then
    perform set_config('horsegpt.fact_reason', 'member correction ' || v_id::text, true);
    update horsegpt.known_facts k set status = 'disputed' where k.id = p_fact;
    perform set_config('horsegpt.fact_reason', '', true);
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_job_posts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_internal boolean := coalesce(current_setting('horsegpt.job_internal', true), 'off') = 'on';
        v_admin boolean := horsegpt.is_admin();
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null or new.report_count <> 0 then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_confirmed_adult(new.poster_id) then
      raise exception 'HG_ADULTS_ONLY: job posts are for members 18 or older' using errcode = '42501';
    end if;
    if not v_admin and (select count(*) from horsegpt.job_posts j
                        where j.poster_id = new.poster_id and j.created_at > now() - interval '1 day') >= horsegpt.setting_int('job_posts_per_day', 5) then
      raise exception 'HG_JOB_LIMIT: % job posts a day', horsegpt.setting_int('job_posts_per_day', 5) using errcode = '54000';
    end if;
  else
    if new.poster_id is distinct from old.poster_id or new.created_at is distinct from old.created_at then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by
        or new.report_count is distinct from old.report_count) and not v_admin and not v_internal then
      raise exception 'Only an admin can change that' using errcode = '42501';
    end if;
  end if;
  if new.profile_id is not null and (tg_op = 'INSERT' or new.profile_id is distinct from old.profile_id)
     and not exists (select 1 from horsegpt.profiles p where p.id = new.profile_id and p.owner_id = new.poster_id and not p.is_minor) then
    raise exception 'HG_NOT_YOUR_PAGE: post for a page you own' using errcode = '42501';
  end if;
  if (tg_op = 'INSERT' or new.expires_on is distinct from old.expires_on)
     and not v_internal and (new.expires_on < current_date or new.expires_on > current_date + 90) then
    raise exception 'HG_JOB_EXPIRY: pick an end date within 90 days' using errcode = '22023';
  end if;
  if (tg_op = 'INSERT' or new.description is distinct from old.description or new.title is distinct from old.title
      or new.pay_text is distinct from old.pay_text)
     and (concat_ws(' ', new.title, new.description, new.pay_text) ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
          or concat_ws(' ', new.title, new.description, new.pay_text) ~ '\(?[0-9]{3}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4}') then
    raise exception 'HG_NO_CONTACT: leave out phone numbers and emails; people answer by HorseGPT message' using errcode = '22023';
  end if;
  if new.hidden_at is not null and new.hidden_by is null and v_admin then new.hidden_by := (select auth.uid()); end if;
  if new.hidden_at is null then new.hidden_by := null; end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.research_request(p_subject_kind text, p_subject_ref text, p_question text, p_conversation uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.research_jobs r
       where r.asked_by = v_me and r.created_at > now() - interval '1 day') >= horsegpt.setting_int('research_requests_per_day', 20) then
    raise exception 'HG_RESEARCH_LIMIT: % research requests a day', horsegpt.setting_int('research_requests_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.research_jobs (asked_by, conversation_id, subject_kind, subject_ref, question)
  values (v_me, p_conversation, p_subject_kind, nullif(btrim(coalesce(p_subject_ref, '')), ''), btrim(p_question))
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.service_request_create(p_kind text, p_subject text, p_body text, p_details jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(request_id uuid, ticket_id uuid, ticket_no bigint, due_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); t record; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind not in ('entry_service', 'custom_software') then raise exception 'HG_BAD_KIND: unknown service' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) < 10 then raise exception 'HG_EMPTY: tell us a bit more' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.service_requests s where s.user_id = v_me and s.created_at > now() - interval '1 day') >= horsegpt.setting_int('service_requests_per_day', 5) then
    raise exception 'HG_SERVICE_LIMIT: % requests a day', horsegpt.setting_int('service_requests_per_day', 5) using errcode = '54000';
  end if;
  select * into t from horsegpt.support_ticket_create('other',
    left((case p_kind when 'entry_service' then 'Entry service: ' else 'Custom software: ' end) || btrim(coalesce(p_subject, 'request')), 160),
    left(btrim(p_body), 8000), null, case p_kind when 'entry_service' then '/services/entries' else '/services/custom' end);
  insert into horsegpt.service_requests (user_id, kind, ticket_id, details)
  values (v_me, p_kind, t.id, case when jsonb_typeof(p_details) = 'object' then p_details else '{}'::jsonb end)
  returning id into v_id;
  return query select v_id, t.id, t.ticket_no, t.due_at;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.submit_legal_request(p_kind text, p_email text, p_payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_recent int;
begin
  if not horsegpt_lockbox.rate_ok('submit_legal_request:ip', horsegpt_lockbox.client_ip(), 10, interval '1 hour') then
    raise exception 'HG_LEGAL_LIMIT: too many requests from this email today' using errcode = 'P0001';
  end if;
  if p_kind not in ('privacy', 'copyright', 'correction', 'parent') then
    raise exception 'HG_LEGAL_KIND' using errcode = 'P0001';
  end if;
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then
    raise exception 'HG_LEGAL_EMAIL' using errcode = 'P0001';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or pg_column_size(p_payload) >= 16000 then
    raise exception 'HG_LEGAL_PAYLOAD' using errcode = 'P0001';
  end if;
  select count(*) into v_recent from horsegpt.legal_requests
    where lower(email) = lower(p_email) and created_at > now() - interval '1 day';
  if v_recent >= horsegpt.setting_int('legal_requests_per_day', 5) then
    raise exception 'HG_LEGAL_LIMIT: too many requests from this email today' using errcode = 'P0001';
  end if;
  insert into horsegpt.legal_requests (kind, email, payload, submitted_by)
  values (p_kind, lower(p_email), p_payload, auth.uid())
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.support_ticket_reply(p_ticket uuid, p_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.support_tickets t where t.id = p_ticket and t.user_id = v_me) then
    raise exception 'Ticket not found' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.support_messages m join horsegpt.support_tickets t on t.id = m.ticket_id
       where t.user_id = v_me and m.author_id = v_me and m.created_at > now() - interval '1 day') >= horsegpt.setting_int('support_replies_per_day', 50) then
    raise exception 'HG_TICKET_LIMIT: too many messages today' using errcode = '54000';
  end if;
  insert into horsegpt.support_messages (ticket_id, author_id, body) values (p_ticket, v_me, btrim(p_body)) returning id into v_id;
  update horsegpt.support_tickets t set status = 'open', closed_at = null,
    due_at = case when t.status = 'open' then t.due_at else horsegpt.add_business_days(now(), 2) end
  where t.id = p_ticket;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.upload_reread(p_upload uuid, p_model text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_job uuid;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload
       and u.owner_id = v_me and u.status in ('needs_review', 'needs_retake', 'failed')) then
    raise exception 'HG_NOT_READY: this file cannot be read again now' using errcode = '22023';
  end if;
  if p_model is not null and (p_model !~ '^[A-Za-z0-9._:/-]{1,80}$' or p_model ~ '\.\.') then
    raise exception 'HG_BAD_MODEL: unknown model' using errcode = '22023';
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.upload_log g join horsegpt.uploads u on u.id = g.upload_id
       where u.owner_id = v_me and g.step = 'reread' and g.at > now() - interval '1 day') >= horsegpt.setting_int('upload_rereads_per_day', 20) then
    raise exception 'HG_REREAD_LIMIT: % second reads a day; try again tomorrow', horsegpt.setting_int('upload_rereads_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.extraction_jobs (upload_id, owner_id, model) values (p_upload, v_me, p_model) returning id into v_job;
  update horsegpt.uploads set status = 'queued', retake_tip = null where id = p_upload;
  perform horsegpt.records_log(p_upload, v_job, 'reread', p_model, null, null);
  return v_job;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.upload_share_link(p_upload uuid, p_days integer DEFAULT 7, p_label text DEFAULT NULL::text)
 RETURNS TABLE(share_id uuid, token text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_token text; v_id uuid; v_exp timestamptz;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload and u.owner_id = v_me) then
    raise exception 'HG_NOT_OWNER: only the person who added the file can share it' using errcode = '42501';
  end if;
  if p_days is null or p_days not between 1 and 30 then
    raise exception 'HG_BAD_DAYS: a link lasts 1 to 30 days' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.upload_shares s where s.owner_id = v_me and s.token_hash is not null
        and s.created_at > now() - interval '1 day') >= horsegpt.setting_int('upload_links_per_day', 50) then
    raise exception 'HG_SHARE_LIMIT: % links a day; try again tomorrow', horsegpt.setting_int('upload_links_per_day', 50) using errcode = '54000';
  end if;
  v_token := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  v_exp := now() + make_interval(days => p_days);
  insert into horsegpt.upload_shares (upload_id, owner_id, token_hash, label, expires_at)
  values (p_upload, v_me, encode(extensions.digest(v_token, 'sha256'), 'hex'),
          nullif(left(btrim(coalesce(p_label, '')), 80), ''), v_exp)
  returning id into v_id;
  perform horsegpt.records_log(p_upload, null, 'shared_link', null, null, null);
  return query select v_id, v_token, v_exp;
end $function$;
