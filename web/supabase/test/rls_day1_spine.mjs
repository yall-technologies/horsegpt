// Day-1 spine: waitlist is admin-read, members cannot read lockbox handoff tokens, username join stays open.
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];

async function check(name, fn) {
  await db.query("begin");
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}

async function as(role, uid) {
  await db.query("reset role");
  await db.query("select set_config('request.jwt.claims', $1, true)", [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}

await check("anon invite_open accepts unknown as unknown", async () => {
  await as("anon", null);
  const { rows } = await db.query("select horsegpt.invite_open($1) as s", ["no-such-code"]);
  if (rows[0].s !== "unknown") throw new Error("expected unknown");
});

await check("anon cannot read invite_waitlist", async () => {
  await as("anon", null);
  try {
    await db.query("select id from horsegpt.invite_waitlist");
    throw new Error("anon read waitlist");
  } catch (e) {
    if (e.message === "anon read waitlist") throw e;
  }
});

await check("anon cannot execute invite_phone_hint", async () => {
  await as("anon", null);
  try {
    await db.query("select horsegpt.invite_phone_hint('abc')");
    throw new Error("anon hint still granted");
  } catch (e) {
    if (e.message === "anon hint still granted") throw e;
  }
});

await check("authenticated member cannot read parent_handoff_tokens", async () => {
  await as("authenticated", "00000000-0000-4000-8000-000000000001");
  try {
    const { rows } = await db.query("select id from horsegpt_lockbox.parent_handoff_tokens");
    if (rows.length) throw new Error("member saw lockbox tokens");
  } catch (e) {
    if (e.message === "member saw lockbox tokens") throw e;
  }
});

await db.end();
if (failures.length) {
  console.log(`${passed} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`${passed} passed`);
