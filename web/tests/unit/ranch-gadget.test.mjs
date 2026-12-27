// RanchWatch: what the gadget address takes and turns away before it asks the database anything.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gadgetAsk } from "../../src/features/ranchwatch/domain/gadget-ask.ts";

const KEY = `ranch_${"a".repeat(43)}`;
const send = (body, headers = { authorization: `Bearer ${KEY}` }) => gadgetAsk(new Request("http://localhost/api/ranch/reading", { method: "POST", headers, body }));

test("no key, or one with the wrong shape, gets 401", async () => {
  assert.deepEqual(await send('{"value":40}', {}), { refused: "no_key", status: 401 });
  for (const authorization of [KEY, "Bearer ranch_short", `Bearer ${KEY}a`, `Basic ${KEY}`, `Bearer ${KEY.replace("ranch_", "other_")}`]) assert.equal((await send('{"value":40}', { authorization })).status, 401);
});
test("a body that says it is too long gets 400 before it is read, and one that is too long without saying so gets 400 after", async () => {
  let read = false;
  const claimed = { headers: new Headers({ authorization: `Bearer ${KEY}`, "content-length": "1001" }), text: async () => { read = true; return '{"value":40}'; } };
  assert.deepEqual(await gadgetAsk(claimed), { refused: "bad_reading", status: 400 });
  assert.equal(read, false);
  const quiet = { headers: new Headers({ authorization: `Bearer ${KEY}` }), text: async () => JSON.stringify({ value: 40, pad: "x".repeat(1000) }) };
  assert.equal((await gadgetAsk(quiet)).status, 400);
});
test("words that aren't a reading get 400", async () => {
  for (const body of ["", "null", "not json", "[]", '{"value":"40"}', '{"state":"toString"}', '{"state":"sideways"}']) assert.equal((await send(body)).status, 400, body);
});
test("a number or a known state goes through with its key", async () => {
  assert.deepEqual(await send('{"value":-4.5}'), { key: KEY, value: -4.5, state: null });
  assert.deepEqual(await send('{"state":"open"}'), { key: KEY, value: null, state: "open" });
});
