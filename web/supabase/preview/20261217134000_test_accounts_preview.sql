-- READ-ONLY preview for 20261217130000_horsegpt_test_accounts.sql. Run on the live DB BEFORE applying.
-- (After applying, replace the CTE by: select user_id from horsegpt.accounts where is_test)
with t as (
  select a.user_id from horsegpt.accounts a join auth.users u on u.id = a.user_id
   where u.email ilike '%hgtest-%' or u.email ilike '%@example.test' or u.email ilike 'e2e.%' or lower(btrim(a.first_name)) = 'test'
)
select 'account' as what, a.user_id::text as id, a.first_name || ' ' || a.last_name || ' <' || u.email || '>' as label, a.status as extra
  from t join horsegpt.accounts a using (user_id) join auth.users u on u.id = a.user_id
union all select 'listing', l.id::text, l.title, l.status || ' $' || coalesce(l.price_cents / 100, 0) from horsegpt.listings l where l.seller_id in (select user_id from t)
union all select 'auction', x.id::text, x.title, x.status from horsegpt.auctions x where x.host_id in (select user_id from t)
union all select 'event auction lot', x.id::text, x.title, x.status from horsegpt.event_auction_lots x where x.seller_id in (select user_id from t)
union all select 'learn course', c.id::text, c.title, c.status from horsegpt.learn_courses c where c.author_id in (select user_id from t)
union all select 'page', p.id::text, p.name, p.kind::text from horsegpt.profiles p where p.owner_id in (select user_id from t)
union all select 'notification', n.id::text, n.title, n.kind from horsegpt.notifications n where n.actor in (select user_id from t) or n.title ilike 'test%'
order by 1, 3;
