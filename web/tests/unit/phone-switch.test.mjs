// One switch for cell numbers: the Admin flag phone_signin. No screen may go back to its own environment setting.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const WEB = fileURLToPath(new URL("../..", import.meta.url));
const code = ["app", "components", "lib", "src"].flatMap((dir) => readdirSync(join(WEB, dir), { recursive: true })
  .filter((f) => /\.tsx?$/.test(f)).map((f) => join(WEB, dir, f)));

test("nothing reads PHONE_SIGNIN from the environment", () => {
  assert.ok(code.length > 0);
  assert.deepEqual(code.filter((f) => readFileSync(f, "utf8").includes("PHONE_SIGNIN")), []);
});

test("adding a cell number checks the same switch as signing in with one", () => {
  for (const action of ["send-cell-code", "confirm-cell-code", "send-sign-in-code"]) {
    const src = readFileSync(join(WEB, `src/features/accounts-signin/actions/${action}.ts`), "utf8");
    assert.ok(src.includes("await phoneSignInOn()"), action);
  }
});
