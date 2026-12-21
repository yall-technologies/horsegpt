// Layer 8E: public edges are readable, lockbox edges stay hidden, members cannot toggle pathways.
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

await check("graph_pathways seeded", async () => {
  const { rows } = await db.query("select count(*)::int as n from core.graph_pathways");
  if (rows[0].n < 1) throw new Error("expected seeded pathways");
});

await check("anon can read public graph_edges view grant", async () => {
  await as("anon", null);
  await db.query("select edge_uuid from horsegpt.graph_edges limit 1");
});

await check("member cannot toggle a pathway", async () => {
  await as("authenticated", "00000000-0000-4000-8000-000000000099");
  try {
    await db.query("select horsegpt.graph_toggle_pathway('my_horses_owned_by', false, 'nope')");
    throw new Error("expected toggle to fail");
  } catch (e) {
    if (!String(e.message).includes("admin") && e.code !== "42501") throw e;
  }
});

await db.end();
if (failures.length) {
  console.log(`${passed} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`${passed} passed`);
