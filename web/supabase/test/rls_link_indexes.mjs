// Every link between tables has an index, so deleting or looking up the linked row never reads the whole table.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_link_indexes.mjs
import { asOwner, check, db, finish } from "./harness/rls-harness.mjs";

// An index serves a link when the link's columns come first in it. One that only skips empty values serves it too.
const UNINDEXED = `
  select c.conrelid::regclass::text || ' (' || cols.names || ')' as link
  from pg_constraint c
  cross join lateral (
    select string_agg(a.attname, ', ' order by k.place) as names, array_agg(k.num order by k.num) as nums
    from unnest(c.conkey) with ordinality k(num, place)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.num
  ) cols
  where c.contype = 'f' and c.connamespace = 'horsegpt'::regnamespace
    and not exists (
      select 1 from pg_index i
      where i.indrelid = c.conrelid and i.indisvalid
        and (i.indpred is null or pg_get_expr(i.indpred, i.indrelid) = '(' || cols.names || ' IS NOT NULL)')
        and cols.nums = (
          select array_agg(n order by n) from unnest((i.indkey::int2[])[0:cardinality(c.conkey) - 1]) n
        )
    )
  order by 1`;

await check("every link between tables has an index", async () => {
  await asOwner();
  const { rows } = await db.query(UNINDEXED);
  if (rows.length) throw new Error(`${rows.length} without one: ${rows.map((r) => r.link).join("; ")}`);
});
await finish();
