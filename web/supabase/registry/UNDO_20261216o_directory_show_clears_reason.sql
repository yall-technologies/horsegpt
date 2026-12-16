-- UNDO 20261216o: put back the 20261216e version of horsegpt_business_admin_hide (Show keeps the old reason).
-- Listings shown after 20261216o: their old reason is in horsegpt_read.listing_admin_log (action='show', before->>'hidden_reason').

create or replace function public.horsegpt_business_admin_hide(p_key text, p_actor text, p_listing text, p_hide boolean, p_reason text)
returns boolean language plpgsql volatile security definer set search_path to '' as $function$
declare v_prev record;
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'say why (3+ letters)' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt_read.listing_merge m where m.dup_id = p_listing) then
    raise exception 'this listing is a merged copy: split it first' using errcode = '22023'; end if;
  select b.hidden, b.hidden_reason into v_prev from horsegpt_read.businesses b where b.listing_id = p_listing for update;
  if not found then raise exception 'no such listing' using errcode = 'P0002'; end if;
  update horsegpt_read.businesses b
     set hidden = p_hide, hidden_reason = case when p_hide then 'admin: ' || left(btrim(p_reason), 200) else b.hidden_reason end
   where b.listing_id = p_listing;
  insert into horsegpt_read.listing_admin_log (actor, action, listing_id, before, after, reason)
  values (left(p_actor, 80), case when p_hide then 'hide' else 'show' end, p_listing,
          jsonb_build_object('hidden', v_prev.hidden, 'hidden_reason', v_prev.hidden_reason),
          jsonb_build_object('hidden', p_hide), left(btrim(p_reason), 500));
  return true;
end $function$;
