// Face ID answers, signed with real keys made here: only the right device, question, site and a checked person get through.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { clientDataOk, counterOk, deviceCounter, passkeySite, signatureOk } from "../../src/features/accounts-signin/domain/passkey-check.ts";
import { deviceName, fromUrl64, toUrl64 } from "../../src/features/accounts-signin/domain/passkey-browser.ts";

const host = "www.horsegpt.com";
const b64 = (v) => Buffer.from(v).toString("base64url");
const sha = (v) => createHash("sha256").update(v).digest();
const client = (over = {}) => b64(JSON.stringify({ type: "webauthn.get", challenge: "q1", origin: `https://${host}`, ...over }));
function device(flags = 0x05, count = 7, site = "horsegpt.com") {
  const tail = Buffer.alloc(5);
  tail[0] = flags;
  tail.writeUInt32BE(count, 1);
  return b64(Buffer.concat([sha(site), tail]));
}
const want = { type: "webauthn.get", challenge: "q1", host };

test("a right answer passes, for both kinds of key", () => {
  for (const pair of [generateKeyPairSync("ec", { namedCurve: "P-256" }), generateKeyPairSync("rsa", { modulusLength: 2048 })]) {
    const answer = { authenticatorData: device(), clientDataJSON: client() };
    const signed = Buffer.concat([Buffer.from(answer.authenticatorData, "base64url"), sha(Buffer.from(answer.clientDataJSON, "base64url"))]);
    const full = { ...answer, signature: b64(sign("sha256", signed, pair.privateKey)) };
    const key = { public_key_spki: b64(pair.publicKey.export({ format: "der", type: "spki" })) };
    assert.ok(signatureOk(key, full));
    assert.ok(!signatureOk(key, { ...full, authenticatorData: device(0x05, 8) }), "changed data passed");
    const other = generateKeyPairSync("ec", { namedCurve: "P-256" }).publicKey;
    assert.ok(!signatureOk({ public_key_spki: b64(other.export({ format: "der", type: "spki" })) }, full), "another device passed");
  }
  assert.ok(clientDataOk(client(), want));
  assert.equal(deviceCounter(device(), host), 7);
});

test("a wrong question, page, step or junk is refused", () => {
  for (const over of [{ challenge: "q2" }, { origin: "https://horsegpt.com.evil.test" }, { origin: `http://${host}` }, { type: "webauthn.create" }]) assert.ok(!clientDataOk(client(over), want), JSON.stringify(over));
  assert.ok(!clientDataOk("junk", want));
});

test("a tap without a face or finger check, or another site, is refused", () => {
  assert.equal(deviceCounter(device(0x01), host), null);
  assert.equal(deviceCounter(device(0x04), host), null);
  assert.equal(deviceCounter(device(0x05, 7, "evil.test"), host), null);
  assert.equal(deviceCounter("abc", host), null);
});

test("a copied key is caught by its counter; devices that don't count are fine", () => {
  assert.ok(counterOk(0, 0) && counterOk(3, 4));
  assert.ok(!counterOk(4, 4) && !counterOk(4, 3) && !counterOk(4, 0));
});

test("one key for every horsegpt.com address, never a look-alike", () => {
  assert.equal(passkeySite("admin.horsegpt.com"), "horsegpt.com");
  assert.equal(passkeySite("evilhorsegpt.com"), "evilhorsegpt.com");
  assert.equal(passkeySite("localhost:3000"), "localhost");
});

test("bytes survive the trip and devices get plain names", () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  assert.deepEqual(fromUrl64(toUrl64(bytes.buffer)), bytes);
  assert.equal(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "iPhone");
});
