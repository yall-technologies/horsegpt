import pg from "pg"; import {readFileSync,readdirSync} from "node:fs"; import {join} from "node:path";
const db=new pg.Client({connectionString:process.env.DATABASE_URL}); await db.connect();
await db.query(readFileSync("supabase/test/auth_stub.sql","utf8"));
for (const f of readdirSync("supabase/migrations").filter(f=>f.endsWith(".sql")).sort()) {
  try { await db.query(readFileSync(join("supabase/migrations",f),"utf8")); console.log("ok",f); }
  catch(e){ console.log("FAIL",f,e.message); process.exit(1);} }
await db.end();
