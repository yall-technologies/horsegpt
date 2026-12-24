import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// SAAS-019: nothing a member or admin saved may go away on one tap. Every form or button that runs a
// delete, remove, revoke or withdraw action needs a second tap (SureButton, ConfirmButton, `sure`) or an asked-first step.
const VERB = /^(delete|remove|revoke|withdraw|cancel|clear|discard|drop|semenDelete|stopFeed)[A-Z]\w*$/;
const ASKS = /SureButton|ConfirmButton|\bsure=|window\.confirm|[aA]rmed|setSure|setAsk|\basking\b|onDelete=/;
// The share's UUID has to be typed in first, so this can't be a slip of the thumb.
const ASKED_ANOTHER_WAY = new Set(["revokeShareAction"]);

function* files(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (p.endsWith(".tsx")) yield p;
  }
}

/** The JSX right after the action: up to the end of its form or button. */
function piece(text, at) {
  const ends = ["</form>", "/>\n", "</Button>"].map((e) => text.indexOf(e, at)).filter((i) => i > 0);
  const form = text.lastIndexOf("<form", at) > text.lastIndexOf(">", at - 1);
  return text.slice(Math.max(0, text.lastIndexOf("<", at)), form ? text.indexOf("</form>", at) : Math.min(...ends, at + 900));
}

test("every delete asks twice", () => {
  const bad = [];
  for (const root of ["app", "components", "src"]) for (const f of files(root)) {
    const text = readFileSync(f, "utf8");
    for (const m of text.matchAll(/action=\{(\w+)\}/g)) {
      if (!VERB.test(m[1]) || ASKED_ANOTHER_WAY.has(m[1])) continue;
      if (!ASKS.test(piece(text, m.index))) bad.push(`${f}: ${m[1]}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("a delete run straight from a button sits behind a second tap", () => {
  const bad = [];
  for (const root of ["app", "components", "src"]) for (const f of files(root)) {
    const text = readFileSync(f, "utf8");
    if (/await (delete|remove|revoke|withdraw|clear|discard|drop|stopFeed)\w*Action\(/.test(text) && !ASKS.test(text)) bad.push(f);
  }
  assert.deepEqual(bad, []);
});

test("the shared forms hand `sure` to the button", () => {
  for (const f of ["community/action-form", "events/event-form", "producer/office-form", "events-extra/act-form", "breeding/action-form"]) {
    assert.match(readFileSync(`components/${f}.tsx`, "utf8"), /<SureButton type="submit" again=\{sure\}/, f);
  }
});
