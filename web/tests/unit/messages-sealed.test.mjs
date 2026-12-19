// Messages W32: sealed chats lock words on the device; only device keys the box was made for can open it, and the
// private part of a key never leaves the device.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDeviceKeys, readBox, seal, unseal } from "../../src/features/messages/domain/sealed-crypto.ts";

test("sealed: both people's devices open it, a stranger's can't, the server sees no words", async () => {
  const [a, b, c] = [await makeDeviceKeys(), await makeDeviceKeys(), await makeDeviceKeys()];
  assert.equal("d" in a.publicJwk, false);
  const box = await seal("Gate code 4410", { id: "ka", privateKey: a.privateKey }, [{ id: "ka", jwk: a.publicJwk }, { id: "kb", jwk: b.publicJwk }]);
  assert.equal(box.includes("4410"), false);
  assert.ok(readBox(box));
  assert.equal(await unseal(box, { id: "kb", privateKey: b.privateKey }, a.publicJwk), "Gate code 4410");
  assert.equal(await unseal(box, { id: "ka", privateKey: a.privateKey }, a.publicJwk), "Gate code 4410");
  assert.equal(await unseal(box, { id: "kc", privateKey: c.privateKey }, a.publicJwk), null);
  assert.equal(await unseal(box, { id: "kb", privateKey: c.privateKey }, a.publicJwk), null);
  assert.equal(readBox("not json"), null);
});
