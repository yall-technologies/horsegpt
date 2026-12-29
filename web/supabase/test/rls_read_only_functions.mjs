// The app's data API runs a function marked stable or immutable without the right to write. One that writes anyway works in every
// database test and fails for every member, as the claim links did. Usage: DATABASE_URL=postgres://... node supabase/test/rls_read_only_functions.mjs
import { check, db, finish } from "./harness/rls-harness.mjs";

const WRITES = String.raw`\m(insert\s+into|delete\s+from|update\s+(only\s+)?[a-z_]+\.[a-z_]+|for\s+update|nextval)`;
// How deep one function may call another before the writing starts.
const DEPTH = 4;

await check("no function members can call is marked read-only and writes", async () => {
  const { rows } = await db.query(`
    with recursive f as (
      select p.oid, n.nspname || '.' || p.proname as name, p.provolatile, p.prosrc
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('horsegpt', 'horsegpt_lockbox', 'core', 'ident') and p.prokind = 'f'
    ), writing (oid, name, depth) as (
      select oid, name, 0 from f where prosrc ~* $1
      union
      select f.oid, f.name, w.depth + 1 from f join writing w on w.oid <> f.oid and w.depth < $2 and position(w.name || '(' in f.prosrc) > 0
    )
    select distinct f.name from f join writing w using (oid)
     where f.provolatile <> 'v' and (has_function_privilege('authenticated', f.oid, 'execute') or has_function_privilege('anon', f.oid, 'execute')
       -- called by name from the list of app parts, so the walk above can't see the call
       or f.name in (select 'horsegpt.' || fn from horsegpt_lockbox.app_parts where kind <> 'horse_move'))
     order by 1`, [WRITES, DEPTH]);
  if (rows.length) throw new Error(`mark these volatile: ${rows.map((r) => r.name).join(", ")}`);
});
await finish();
