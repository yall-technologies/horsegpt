-- Undo of 20261227020400_horsegpt_counter_orders.sql. Put the older web version back first. What members saved in the new tables goes with them.
CREATE OR REPLACE FUNCTION horsegpt.listing_photo_visible(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.is_member() and (
    split_part(coalesce(p_name, ''), '/', 1) = (select auth.uid())::text
    or exists (select 1 from horsegpt.listings l where l.seller_id::text = split_part(p_name, '/', 1) and l.photos @> jsonb_build_array(jsonb_build_object('path', p_name)) and horsegpt.can_view_listing(l.id))
    or exists (select 1 from horsegpt.shops s where s.logo_path = p_name and horsegpt.can_see_shop(s.id))
    or exists (select 1 from horsegpt.shop_products x where x.photos @> jsonb_build_array(jsonb_build_object('path', p_name)) and horsegpt.can_see_shop(x.shop_id) and (x.status = 'live' or horsegpt.shop_is_mine(x.shop_id))));
$function$;
drop function if exists
  horsegpt.store_day(uuid,date),
  horsegpt.store_day_go(uuid,date),
  horsegpt.store_proof_visible(text),
  horsegpt.store_special_save(uuid,uuid,jsonb),
  horsegpt.store_special_step(uuid,text,jsonb),
  horsegpt.store_stop_add(uuid,date,uuid,double precision,double precision),
  horsegpt.store_stop_done(uuid,text,text),
  horsegpt.store_stop_mine(uuid),
  horsegpt.store_stop_missed(uuid,text),
  horsegpt.store_stop_shift(uuid,integer),
  horsegpt.store_to_deliver(uuid),
  horsegpt.store_zone_save(uuid,uuid,jsonb) cascade;
