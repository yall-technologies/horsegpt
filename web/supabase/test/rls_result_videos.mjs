// A video on a published run (20261225120500): it is seen exactly by whoever sees the post, and only its own author puts it there. Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_result_videos.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, member } from "./harness/profiles_social-helpers.mjs";

const RUN = "a".repeat(64);
const OTHER = "b".repeat(64);
const ADD = "select horsegpt.result_video_add($1, $2, 'c2FtcGxl')";
const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
const enter = async (uid) => { await asOwner(); await as("authenticated", uid); };
const seen = async (uid, run = RUN) => { await enter(uid); return (await db.query("select post_id from horsegpt.result_videos where run_key = $1", [run])).rows.map((r) => r.post_id); };
const runs = async (uid) => { await enter(uid); return (await db.query("select run_key from horsegpt.result_video_runs($1)", [[RUN, OTHER]])).rows.map((r) => r.run_key); };

async function post(uid, audience = "everyone", file = "run.mp4") {
  await enter(uid);
  return (await db.query("insert into horsegpt.posts (media, audience) values (array[$1], $2) returning id", [`${uid}/sample/0-${file}`, audience])).rows[0].id;
}

await check("everyone sees a video posted for everyone, and nobody else sees one posted for only me", async () => {
  const [a, b] = [await member(), await member()];
  const open = await post(a);
  await db.query(ADD, [open, RUN]);
  const closed = await post(a, "only_me");
  await db.query(ADD, [closed, OTHER]);
  same([await seen(b), await seen(b, OTHER), await runs(b)], [[open], [], [RUN]], "another member");
  same([await seen(a, OTHER), (await runs(a)).sort()], [[closed], [RUN, OTHER]], "the author");
});

await check("a video goes when an admin hides the post, when either blocks the other, and when the post is deleted", async () => {
  const [a, b] = [await member(), await member()];
  const id = await post(a);
  await db.query(ADD, [id, RUN]);
  same(await seen(b), [id], "before");
  await db.query("insert into horsegpt.blocks (blocked) values ($1)", [a]);
  same(await seen(b), [], "blocked");
  await db.query("delete from horsegpt.blocks where blocked = $1", [a]);
  await db.query("select horsegpt.report_item('post', $1, 'spam', null)", [id]);
  await asOwner();
  const boss = await admin();
  const { id: report } = (await db.query("select id from horsegpt.reports where target_id = $1", [id])).rows[0];
  await as("authenticated", boss);
  await db.query("select horsegpt.admin_resolve_report($1, 'hide', null)", [report]);
  same(await seen(b), [], "hidden");
  await enter(a);
  await db.query("delete from horsegpt.posts where id = $1", [id]);
  same(await seen(a), [], "deleted");
});

await check("only the author adds or takes off a video, it has to be a video, and the table can't be written by hand", async () => {
  const [a, b] = [await member(), await member()];
  const id = await post(a);
  await enter(b);
  await mustFail(ADD, [id, RUN], /HG_NOT_YOURS/);
  await enter(a);
  await db.query(ADD, [id, RUN]);
  await enter(b);
  await db.query("select horsegpt.result_video_drop($1)", [id]);
  same(await seen(a), [id], "somebody else took it off");
  await mustFail("delete from horsegpt.result_videos", [], /permission denied/);
  await mustFail("insert into horsegpt.result_videos (post_id, user_id, run_key, run_token) values ($1, $2, $3, 'x')", [id, a, RUN], /permission denied/);
  await db.query("select horsegpt.result_video_drop($1)", [id]);
  same(await seen(a), [], "the author took it off");
  const photo = await post(a, "everyone", "run.jpg");
  await mustFail(ADD, [photo, RUN], /HG_NOT_YOURS/);
});

await check("one member can put only as many on a run as Admin allows", async () => {
  const a = await member();
  await asOwner();
  await db.query("update horsegpt.system_settings set value = '1' where key = 'results_videos_member'");
  const [first, second] = [await post(a), await post(a)];
  await db.query(ADD, [first, RUN]);
  await db.query(ADD, [first, RUN]);
  await mustFail(ADD, [second, RUN], /HG_RATE_LIMIT/);
  await db.query(ADD, [second, OTHER]);
});

await check("somebody without an account gets nothing", async () => {
  await asOwner();
  await as("anon");
  await mustFail("select 1 from horsegpt.result_videos", [], /permission denied/);
  await mustFail("select horsegpt.result_video_runs($1)", [[RUN]], /permission denied/);
});

await finish();
