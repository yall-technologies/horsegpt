// Loads a rulebook or results file into knowledge search, as a signed-in admin (password sign-in, never a service key).
// Splits the text into passages of up to 1,200 characters, the same way Admin > Knowledge sources does.
// Usage:
//   node scripts/load-knowledge.mjs --file rules.txt --title "Rulebook name" --publisher "Who" --year 2026 \
//     --url https://example.org/rules.pdf --kind rulebook [--dry-run]
// Env (not needed with --dry-run): ANSWER_TEST_EMAIL, ANSWER_TEST_PASSWORD, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { splitBook } from "../src/features/admin-support/domain/split-book.ts";

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith("--")) continue;
  const k = a.slice(2);
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith("--")) args[k] = true;
  else { args[k] = next; i++; }
}
const fail = (m) => { console.error(m); process.exit(1); };
if (!args.file || !args.title || !args.url) fail("Need --file, --title and --url (plus --publisher, --year, --kind rulebook|results|other).");
if (!/^https?:\/\/\S+$/.test(args.url)) fail("--url must start with https:// or http://");
const kind = args.kind ?? "other";
if (!["rulebook", "results", "other"].includes(kind)) fail("--kind must be rulebook, results or other");
const year = args.year ? Number(args.year) : null;
if (year !== null && !(Number.isInteger(year) && year >= 1900 && year <= 2100)) fail("--year must be like 2026");

const MAX = 1200;
const chunks = splitBook(readFileSync(args.file, "utf8"), MAX);
if (!chunks.length) fail("The file has no text.");
console.log(`${chunks.length} chunks from ${args.file} (longest ${Math.max(...chunks.map((c) => c.body.length))} characters).`);
if (args["dry-run"]) {
  for (const c of chunks.slice(0, 5)) console.log(`--- ${c.seq} ${c.heading ?? "(no heading)"}\n${c.body.slice(0, 200)}`);
  process.exit(0);
}

const env = process.env;
for (const k of ["ANSWER_TEST_EMAIL", "ANSWER_TEST_PASSWORD", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"])
  if (!env[k]) fail(`Missing setting ${k}`);
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  db: { schema: "horsegpt" }, auth: { persistSession: false },
});
const { error: signInErr } = await sb.auth.signInWithPassword({ email: env.ANSWER_TEST_EMAIL, password: env.ANSWER_TEST_PASSWORD });
if (signInErr) fail(`Sign-in failed: ${signInErr.message}`);

const { data: src, error: srcErr } = await sb.from("knowledge_sources")
  .insert({ title: args.title, publisher: args.publisher === true ? null : args.publisher ?? null, year, url: args.url, kind })
  .select("id").single();
if (srcErr) fail(`Could not add the source (is this account an admin?): ${srcErr.message}`);
for (let i = 0; i < chunks.length; i += 200) {
  const { error } = await sb.from("knowledge_chunks").insert(chunks.slice(i, i + 200).map((c) => ({ source_id: src.id, ...c })));
  if (error) {
    await sb.from("knowledge_sources").delete().eq("id", src.id); // all or nothing
    fail(`Could not add chunks: ${error.message}`);
  }
}
console.log(`Loaded "${args.title}" as source ${src.id} with ${chunks.length} chunks.`);
await sb.auth.signOut();
