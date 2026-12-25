// A throwaway copy of the test database, for tests that must save rows and use several connections at once.
import { spawnSync } from "node:child_process";
import pg from "pg";

const at = (url, name) => { const u = new URL(url); u.pathname = `/${name}`; return u.toString(); };
async function say(url, ...lines) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try { for (const sql of lines) await c.query(sql); } finally { await c.end(); }
}

/** Points DATABASE_URL at a fresh copy. Import the harness after this, so that it connects to the copy. */
export async function ownCopy(tag) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const from = decodeURIComponent(new URL(url).pathname.slice(1));
  const name = `${from}_${tag}`, desk = at(url, from === "postgres" ? "template1" : "postgres");
  const drop = `drop database if exists ${pg.escapeIdentifier(name)} with (force)`;
  await say(desk, drop, `create database ${pg.escapeIdentifier(name)} template ${pg.escapeIdentifier(from)}`);
  process.env.DATABASE_URL = at(url, name);
  return {
    // finish() ends the process on a failure, so the copy is dropped from an exit hook
    dropOnExit() {
      const work = `import pg from "pg"; const c = new pg.Client({ connectionString: process.env.DESK }); await c.connect(); await c.query(process.env.DROP); await c.end();`;
      process.on("exit", () => { spawnSync(process.execPath, ["--input-type=module", "-e", work], { env: { ...process.env, DESK: desk, DROP: drop }, stdio: "inherit" }); });
    },
  };
}
