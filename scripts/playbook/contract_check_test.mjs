// The contract check (web/scripts/contract-check.mjs) must read a filter inside a details column the way the database does:
// "details->>result" is the column "details". A wrong column before the arrow, or one members may not read, stays red.
// It runs the real script on small made-up app files. A stand-in for the database package answers what the schema holds.
import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const COLUMNS = ["id", "kind", "details", "hidden"]; // care_records; members may read all but "hidden"
const PG = `const all = ${JSON.stringify(COLUMNS)};
const col = (a) => ({ relname: "care_records", attname: a });
export default { Client: class {
  async connect() {}
  async end() {}
  async query(q) {
    if (q.includes("has_column_privilege")) return { rows: all.filter((a) => a !== "hidden").map((a) => ({ ...col(a), priv: "SELECT" })) };
    if (q.includes("has_table_privilege") || q.includes("pg_proc") || q.includes("storage.buckets")) return { rows: [] };
    return { rows: all.map(col) };
  }
} };`;

function check(code) {
  const root = mkdtempSync(join(tmpdir(), "contract-"));
  const put = (name, text) => { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), text); };
  try {
    for (const dir of ["app", "scripts", "src/features/admin-support", "src/features/admin-studio"]) mkdirSync(join(root, dir), { recursive: true });
    cpSync(new URL("../../web/scripts/contract-check.mjs", import.meta.url), join(root, "scripts/contract-check.mjs"));
    put("node_modules/pg/package.json", '{ "name": "pg", "type": "module", "exports": "./index.js" }');
    put("node_modules/pg/index.js", PG);
    put("lib/sample.ts", code);
    const run = spawnSync(process.execPath, [join(root, "scripts/contract-check.mjs")], { encoding: "utf8", env: { ...process.env, DATABASE_URL: "none" } });
    return { code: run.status, out: run.stdout + run.stderr };
  } finally { rmSync(root, { recursive: true, force: true }); }
}
const chain = (rest) => `export const q = sb.from("care_records").select("id")${rest};\n`;
const red = (rest, words) => {
  const r = check(chain(rest));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL: 1 mismatch\n/);
  assert.ok(r.out.includes(`lib/sample.ts:1  ${words}`), r.out);
};

test("a filter inside a details column passes, with either arrow and at any depth", () => {
  const r = check(chain(`.eq("details->>result", "twins").in("details->>breeding_id", ids).is("details->a->>b", null).order("details->>on")`));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /ok: every checked name/);
});

test("a wrong column before the arrow fails", () => {
  red(`.eq("detials->>result", "twins")`, "care_records.detials does not exist (eq)");
  red(`.in("result->>details", ids)`, "care_records.result does not exist (in)");
});

test("a column members may not read fails behind an arrow too", () => {
  red(`.eq("hidden->>result", "twins")`, "members have no SELECT grant on care_records.hidden (eq)");
});

test("plain columns are checked as before", () => {
  assert.equal(check(chain(`.eq("kind", "ultrasound")`)).code, 0);
  red(`.eq("result", "twins")`, "care_records.result does not exist (eq)");
  red(`.eq("hidden", "x")`, "members have no SELECT grant on care_records.hidden (eq)");
});
