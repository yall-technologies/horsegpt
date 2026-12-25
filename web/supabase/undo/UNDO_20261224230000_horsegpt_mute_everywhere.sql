-- Undo of 20261224230000_horsegpt_mute_everywhere.sql. Undo this branch's code first. Saved mutes of groups and chats are kept, and do nothing.
CREATE OR REPLACE FUNCTION horsegpt.notify(p_user uuid, p_category text, p_kind text, p_title text, p_body text DEFAULT NULL::text, p_link text DEFAULT NULL::text, p_actor uuid DEFAULT NULL::uuid, p_ref_kind text DEFAULT NULL::text, p_ref_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_in boolean; v_em boolean; v_id uuid;
begin
  if p_user is null or not horsegpt.account_active(p_user) or p_user = p_actor then return null; end if;
  if p_actor is not null and p_category <> 'safety' and (
       exists (select 1 from horsegpt.blocks b where b.blocker = p_user and b.blocked = p_actor)
       or exists (select 1 from horsegpt.mutes m where m.muter = p_user and m.target_kind = 'member' and m.target_id = p_actor)) then
    return null;
  end if;
  select np.in_app, np.email into v_in, v_em from horsegpt.notification_pref(p_user, p_category) np;
  if not v_in and not v_em then return null; end if;
  insert into horsegpt.notifications (user_id, category, kind, title, body, link, actor, ref_kind, ref_id, show_in_app, email_state)
  values (p_user, p_category, p_kind, left(p_title, 200), left(p_body, 1000), p_link, p_actor, p_ref_kind, p_ref_id,
          v_in, case when v_em then 'pending' else 'none' end)
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.market_search(p_kind text DEFAULT NULL::text, p_q text DEFAULT NULL::text, p_breed text DEFAULT NULL::text, p_sex text DEFAULT NULL::text, p_discipline text DEFAULT NULL::text, p_state text DEFAULT NULL::text, p_min_cents bigint DEFAULT NULL::bigint, p_max_cents bigint DEFAULT NULL::bigint, p_min_age integer DEFAULT NULL::integer, p_max_age integer DEFAULT NULL::integer, p_sort text DEFAULT 'new'::text, p_limit integer DEFAULT 24, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, kind text, title text, price_cents bigint, price_mode text, breed text, sex text, color text, foal_year integer, city text, state text, photo_path text, featured boolean, saved boolean, seller_label text, created_at timestamp with time zone, total_count bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with f as (
    select left(btrim(translate(coalesce(p_q, ''), '%_\', '')), 80) q,
           extract(year from now())::int y
  )
  select l.id, l.kind, l.title, l.price_cents, l.price_mode, l.breed, l.sex, l.color, l.foal_year, l.city, l.state,
         l.photos -> 0 ->> 'path', coalesce(l.featured_until > now(), false),
         exists (select 1 from horsegpt.listing_saves s where s.listing_id = l.id and s.user_id = (select auth.uid())),
         horsegpt.member_label(l.seller_id, l.profile_id), l.created_at, count(*) over ()
  from horsegpt.listings l, f
  where horsegpt.is_member() and l.status = 'active' and l.expires_at > now()
    and (p_kind is null or l.kind = p_kind
         or (p_kind = 'lease_share' and l.kind in ('horse_lease', 'horse_share')))
    and (f.q = '' or l.title ilike '%' || f.q || '%' or l.description ilike '%' || f.q || '%'
         or l.breed ilike '%' || f.q || '%' or l.sire ilike '%' || f.q || '%' or l.dam ilike '%' || f.q || '%')
    and (p_breed is null or l.breed ilike p_breed)
    and (p_sex is null or l.sex = p_sex)
    and (p_discipline is null or p_discipline = any (l.disciplines))
    and (p_state is null or l.state = upper(p_state))
    and (p_min_cents is null or l.price_cents >= p_min_cents)
    and (p_max_cents is null or l.price_cents <= p_max_cents)
    and (p_min_age is null or l.foal_year <= f.y - p_min_age)
    and (p_max_age is null or l.foal_year >= f.y - p_max_age)
  order by
    case when p_sort = 'featured' or p_sort is null then coalesce(l.featured_until > now(), false) end desc nulls last,
    case when p_sort = 'price_low' then l.price_cents end asc nulls last,
    case when p_sort = 'price_high' then l.price_cents end desc nulls last,
    l.created_at desc, l.id
  limit least(greatest(coalesce(p_limit, 24), 1), 50) offset least(greatest(coalesce(p_offset, 0), 0), 5000);
$function$;

CREATE OR REPLACE FUNCTION horsegpt.social_my_mutes()
 RETURNS TABLE(target_kind text, target_id uuid, name text, member_no bigint, slug text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.target_kind, m.target_id,
         case m.target_kind when 'member' then coalesce(horsegpt.display_name(m.target_id), 'A member')
              else coalesce((select p.name from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id)), 'A page') end,
         case when m.target_kind = 'member' then horsegpt.member_no_of(m.target_id) end,
         case when m.target_kind = 'profile' then (select p.slug from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id)) end,
         m.created_at
  from horsegpt.mutes m
  where m.muter = (select auth.uid()) and horsegpt.is_member()
  order by m.created_at desc limit 500;
$function$;

drop function if exists horsegpt.muted_place(uuid, text, uuid);
drop function if exists horsegpt.muted_by_me(uuid, uuid);
drop function if exists horsegpt.chat_other(uuid);
alter table horsegpt.mutes drop constraint if exists mutes_target_kind_check;
alter table horsegpt.mutes add constraint mutes_target_kind_check check (target_kind = any (array['member', 'profile'])) not valid;
do $$ begin
  if not exists (select 1 from horsegpt.mutes where target_kind in ('group', 'chat')) then
    alter table horsegpt.mutes validate constraint mutes_target_kind_check;
  end if;
end $$;
