// Messages W24-W26: the call line in a chat, who offers in a group call, network helpers and voice commands.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { readCallLine, callLineText, makesOffer, iceServers, readCommand } from "../../src/features/messages/domain/call.ts";
import { parseRecap } from "../../src/features/messages/domain/call-recap.ts";

test("call lines: length, missed, declined; anything else is not a call", () => {
  const line = (x) => readCallLine({ kind: "call", call: "c1", call_kind: "voice", missed: false, reason: "ended", seconds: 185, ...x });
  assert.equal(callLineText(line()), "Voice call · 3 min");
  assert.equal(callLineText(line({ seconds: 20 })), "Voice call · under a minute");
  assert.equal(callLineText(line({ missed: true, reason: "missed", call_kind: "video" })), "Missed video call");
  assert.equal(callLineText(line({ missed: true, reason: "declined" })), "Voice call declined");
  assert.equal(callLineText(line({ call_kind: "room", seconds: 720 })), "Audio room · 12 min");
  assert.equal(readCallLine({ kind: "animal", id: "x" }), null);
  assert.equal(readCallLine(null), null);
});

test("each pair connects once: exactly one side makes the offer", () => {
  assert.notEqual(makesOffer("a", "b"), makesOffer("b", "a"));
});

test("network helpers: STUN always, relay only with its sign-in; other addresses dropped", () => {
  assert.deepEqual(iceServers("stun:one:3478, http://bad", ""), [{ urls: ["stun:one:3478"] }]);
  assert.deepEqual(iceServers("", "turn:relay:3478", "u", "p"), [{ urls: ["turn:relay:3478"], username: "u", credential: "p" }]);
  assert.deepEqual(iceServers("", "turn:relay:3478"), []);
});

test("voice commands: end call, unmute, mute; other words do nothing", () => {
  assert.equal(readCommand("okay end call"), "end");
  assert.equal(readCommand("hang up"), "end");
  assert.equal(readCommand("Unmute"), "unmute");
  assert.equal(readCommand("mute please"), "mute");
  assert.equal(readCommand("the mare is muted"), null);
});


test("recap reply: summary required, empty to-dos dropped, nothing else kept", () => {
  assert.equal(parseRecap({ todos: [] }), null);
  assert.deepEqual(parseRecap({ summary: " Hay ordered. ", todos: [{ text: "Call farrier", who: "Sam" }, { text: " " }, "x"], extra: 1 }),
    { summary: "Hay ordered.", todos: [{ text: "Call farrier", who: "Sam", when: "" }] });
});

test("no training view or AI export reads call or message tables (BL-12)", () => {
  const dir = new URL("../../supabase/migrations/", import.meta.url).pathname;
  const bad = readdirSync(dir).filter((f) => f.endsWith(".sql")).flatMap((f) => {
    const sql = readFileSync(dir + f, "utf8");
    const views = sql.match(/create (or replace )?view[^;]*(train|export)[^;]*;/gi) ?? [];
    return views.filter((v) => /horsegpt_lockbox\.(dm_|call_)/i.test(v)).map(() => f);
  });
  assert.deepEqual(bad, []);
});
