// The health pages speak to horse people. Notes from whoever wrote the page (what was opened, built or left out) stay off them.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as laminitis from "../../lib/laminitis.ts";
import * as outbreak from "../../lib/outbreak.ts";
import * as firstAid from "../../lib/first-aid.ts";
import * as withdrawal from "../../lib/withdrawal.ts";

const BUILDER = /UNKNOWN|we (could not |did not )?open(ed)?\b|not (been )?opened|was built|characters of the page|not fetched|this session|\bAPI\b/i;
const strings = (v, seen = []) => {
  if (typeof v === "string") seen.push(v);
  else if (v && typeof v === "object" && !(v instanceof RegExp)) for (const x of Object.values(v)) strings(x, seen);
  return seen;
};

for (const [name, mod] of Object.entries({ laminitis, outbreak, firstAid, withdrawal })) {
  test(`${name}: every line a member can read is in plain words`, () => {
    const all = strings({ ...mod });
    assert.ok(all.length > 0);
    assert.deepEqual(all.filter((s) => BUILDER.test(s)), []);
  });
}
