// StatBook (Results and standings), part 6: video, replay links and splits on a run (W42). A member attaches only
// their own video upload (not someone else's file, not a photo); each poster's Who sees it decides who reads the
// row (visitors see Public ones); only the poster can take a row off; splits must be a list. Links: a long https
// link (up to 600 characters after https://) saves on a replay and on a correction's evidence.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_results_6.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { one, q, expect, member } from "./harness/horses_results-helpers.mjs";

const upload = async (owner, mime) => (await one(
  `insert into horsegpt.uploads (owner_id, file_path, mime_type, size_bytes, file_sha256) values ($1::uuid, $3 || '/' || gen_random_uuid() || '.mp4', $2, 1, encode(sha256(random()::text::bytea), 'hex')) returning id`,
  [owner, mime, owner])).id;
const add = (kind, extra) => db.query(
  `insert into horsegpt.run_media (run_kind, run_ref, kind, upload_id, url, splits, audience) values ('published', 'SAMPLE-RUN-1', $1, $2, $3, $4, $5)`,
  [kind, extra.upload ?? null, extra.url ?? null, extra.splits ? JSON.stringify(extra.splits) : null, extra.audience ?? "public"]);

await check("a member attaches only their own video upload", async () => {
  const A = await member(), B = await member();
  await asOwner();
  const mine = await upload(A, "video/mp4"), photo = await upload(A, "image/jpeg"), theirs = await upload(B, "video/mp4");
  await as("authenticated", A);
  await add("video", { upload: mine });
  await mustFail(`insert into horsegpt.run_media (run_kind, run_ref, kind, upload_id) values ('published', 'SAMPLE-RUN-1', 'video', $1)`, [theirs], /own videos/);
  await mustFail(`insert into horsegpt.run_media (run_kind, run_ref, kind, upload_id) values ('published', 'SAMPLE-RUN-1', 'video', $1)`, [photo], /own videos/);
  await asOwner();
  expect((await q(`select 1 from horsegpt.run_media where member_id = $1`, [A])).length === 1, "own video not saved once");
});

await check("Who sees it decides: members read Public and Members rows, visitors only Public", async () => {
  const A = await member(), C = await member();
  await as("authenticated", A);
  await add("replay_link", { url: "https://example.com/sample-replay", audience: "public" });
  await add("splits", { splits: [{ label: "finish", sec: 15.2 }], audience: "members" });
  await add("replay_link", { url: "https://example.com/sample-private", audience: "owner" });
  await as("authenticated", C);
  const seen = await q(`select audience from horsegpt.run_media where member_id = $1 order by audience`, [A]);
  expect(seen.map((r) => r.audience).join() === "members,public", `member sees ${JSON.stringify(seen)}`);
  await as("anon", null);
  const pub = await q(`select audience from horsegpt.run_media where member_id = $1`, [A]);
  expect(pub.length === 1 && pub[0].audience === "public", `visitor sees ${JSON.stringify(pub)}`);
});

await check("only the poster takes a row off; splits must be a list", async () => {
  const A = await member(), C = await member();
  await as("authenticated", A);
  await add("replay_link", { url: "https://example.com/sample-replay-2" });
  const id = (await one(`select id from horsegpt.run_media where member_id = $1`, [A])).id;
  await mustFail(`insert into horsegpt.run_media (run_kind, run_ref, kind, splits) values ('published', 'SAMPLE-RUN-1', 'splits', '{"a":1}')`, [], /check/);
  await as("authenticated", C);
  await db.query(`select horsegpt.run_media_remove($1)`, [id]);
  await asOwner();
  expect((await q(`select 1 from horsegpt.run_media where id = $1`, [id])).length === 1, "someone else removed it");
  await as("authenticated", A);
  await db.query(`select horsegpt.run_media_remove($1)`, [id]);
  await asOwner();
  expect((await q(`select 1 from horsegpt.run_media where id = $1`, [id])).length === 0, "poster couldn't remove it");
});

await check("long https links save on a replay and on a correction's evidence; other links are refused", async () => {
  const A = await member();
  const long = "https://example.com/" + "a".repeat(400);
  await as("authenticated", A);
  await add("replay_link", { url: long });
  await mustFail(`insert into horsegpt.run_media (run_kind, run_ref, kind, url) values ('published', 'SAMPLE-RUN-1', 'replay_link', 'http://example.com/x')`, [], /check/);
  await db.query(`select horsegpt.request_correction('wpra', 'SAMPLE-REF', 'wpra', 'Sample time posted wrong', $1, null, gen_random_uuid())`, [long]);
  await asOwner();
  expect(Number((await one(`select count(*) n from horsegpt.result_corrections where member_id = $1 and evidence_url = $2`, [A, long])).n) === 1, "evidence link not saved");
});

await check("visitors can read every StatBook table that has Public rows (follows, goals, badges, picks, run media)", async () => {
  await as("anon", null);
  for (const t of ["result_follows", "season_goals", "result_badges", "fan_pick_entries", "run_media"]) await q(`select 1 from horsegpt.${t} limit 1`);
});

await finish();
