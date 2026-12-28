// Shared harness for the supabase/test/rls_*.mjs scripts: one pg connection, a rolled-back check(), role switching,
// and finish() which prints "N passed, M failed" and exits non-zero on any failure. Each test part is its own script.
import pg from "pg";

let url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const copy = process.env.TEST_OWN_COPY ? await ownCopy() : null; // see own-copy.mjs
export const db = new pg.Client({ connectionString: url });
await db.connect();

async function ownCopy() {
  const to = new URL(url), side = new URL(url), name = `test_copy_${process.pid}`, from = decodeURIComponent(to.pathname.slice(1));
  side.pathname = "/template1"; // a database can't be copied while anybody is connected to it
  const server = new pg.Client({ connectionString: side.href });
  await server.connect();
  await server.query(`create database ${name} template "${from}"`);
  to.pathname = `/${name}`;
  url = to.href;
  return { drop: async () => { await server.query(`drop database ${name}`); await server.end(); } };
}

let passed = 0;
const failures = [];
export async function check(name, fn) {
  await db.query("begin");
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name); if (process.env.DEBUG) console.log(e.stack);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}
export async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
export async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
export async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
export async function finish() {
  await db.end();
  await copy?.drop();
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) process.exit(1);
}
