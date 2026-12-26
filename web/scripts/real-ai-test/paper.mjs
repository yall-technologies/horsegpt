// Puts one made-up paper in the reading queue, runs the timed job once with a throwaway secret, and prints what came out.
// FILE=<path> reads that made-up file instead, such as a drawn picture. Used by mac.sh when PAPER is set.
import { createClient } from "@supabase/supabase-js"; import pg from "pg"; import { createHash, randomUUID } from "node:crypto"; import { readFileSync } from "node:fs";
const TYPES = { csv: "text/csv", png: "image/png", jpg: "image/jpeg", pdf: "application/pdf" };
const SHEET = "SAMPLE Coggins test (EIA),made up for a test\nHorse,SAMPLE DUSTY ECHO\nSex,Mare\nColor,Bay\nFoaled,2018-04-07\nOwner,Sample Owner\nVeterinarian,Dr. Sample Vet\nLab accession,SAMPLE-20431\nBlood drawn,2026-11-02\nDate reported,2026-11-04\nTest,AGID\nResult,Negative\n";
const file = process.env.FILE, ext = file?.split(".").pop().toLowerCase() ?? "csv", bytes = file ? readFileSync(file) : Buffer.from(SHEET);
const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL }); await db.connect();
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const { rows: [me] } = await db.query("select id from auth.users where email = 'e2e.member@example.test'");
const path = `${me.id}/${randomUUID()}.${ext}`, up = await sb.storage.from("records").upload(path, bytes, { contentType: TYPES[ext] });
if (up.error) { console.log("file not stored:", up.error.message); process.exit(1); }
await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: me.id, role: "authenticated" })]);
await db.query("set role authenticated");
const { rows: [made] } = await db.query("select * from horsegpt.upload_create($1, $2, $3, $4, $5, $6, $7, $8)", [path, TYPES[ext], bytes.length, createHash("sha256").update(bytes).digest("hex"), `sample-coggins.${ext}`, null, null, "private"]);
await db.query("reset role");
for (let i = 0; i < 90 && !(await fetch(`${process.env.APP}/sign-in`).then((x) => x.ok).catch(() => false)); i++) await new Promise((ok) => setTimeout(ok, 1000));
const t = Date.now(), r = await fetch(`${process.env.APP}/api/cron/papers`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
console.log("job answered", r.status, (await r.text()).slice(0, 300), Date.now() - t, "ms");
const show = async (label, sql) => console.log(label, JSON.stringify((await db.query(sql, [made.upload_id])).rows, null, 1));
await show("queue:", "select status, attempts, model, error, ai_down_since from horsegpt.extraction_jobs where upload_id = $1");
await show("paper:", "select status, kind_detected, kind_confidence, report_date from horsegpt.uploads where id = $1");
await show("lines:", "select field, value, confidence from horsegpt.upload_fields where upload_id = $1 order by 1");
await db.end();
