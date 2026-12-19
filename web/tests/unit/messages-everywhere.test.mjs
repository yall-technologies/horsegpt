// Messages W36: storage sizes read plainly, shared words become one message, the up arrow finds my last message, and
// the database keeps backgrounds to plain colours and the text fallback to numbers I saved myself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sizeLabel } from "../../src/features/messages/domain/storage-kinds.ts";
import { sharedText } from "../../src/features/messages/domain/shared-text.ts";
import { lastMineId } from "../../src/features/messages/domain/last-mine.ts";

const sql = readFileSync(new URL("../../supabase/migrations/20261219135000_horsegpt_messages_everywhere.sql", import.meta.url), "utf8");

test("sizes", () => {
  assert.equal(sizeLabel(512), "512 bytes");
  assert.equal(sizeLabel(1536), "1.5 KB");
  assert.equal(sizeLabel(50 * 1024 * 1024), "50 MB");
});

test("shared words: title, words and link once each", () => {
  assert.equal(sharedText({ title: "Sale barn", text: "Sale barn", url: "https://example.test/a" }, 100), "Sale barn\nhttps://example.test/a");
  assert.equal(sharedText({}, 100), "");
  assert.equal(sharedText({ text: "abcdef" }, 3), "abc");
});

test("last mine skips others, hidden and file-only messages", () => {
  const m = (id, from_me, body, hidden = false) => ({ id, from_me, body, hidden });
  assert.equal(lastMineId([m("1", true, "hi"), m("2", false, "yo"), m("3", true, ""), m("4", true, "x", true)]), "1");
  assert.equal(lastMineId([m("1", false, "hi")]), null);
});

test("backgrounds are plain colours; the text number is only one I saved", () => {
  assert.match(sql, /color text not null check \(color ~ '\^#\[0-9A-Fa-f\]\{6\}\$'\)/);
  assert.doesNotMatch(sql, /gradient\(/i);
  const fb = sql.slice(sql.indexOf("create function horsegpt.dm_text_fallback"), sql.indexOf("-- 4. Storage"));
  assert.match(fb, /select e\.phone into v_phone/);
  assert.doesNotMatch(fb, /return u\.phone|select u\.phone/);
});
