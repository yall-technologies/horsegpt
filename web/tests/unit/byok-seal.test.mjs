import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

process.env.BYOK_SEAL_KEY = randomBytes(32).toString("base64");
const { sealKey, openKey } = await import("../../src/features/byok-keys/domain/seal.ts");

test("a sealed key opens to the same text and never contains it", () => {
  const plain = "sk-test-1234567890abcd";
  const sealed = sealKey(plain);
  assert.ok(!sealed.includes(plain));
  assert.equal(openKey(sealed), plain);
  assert.notEqual(sealKey(plain), sealed, "fresh IV each time");
});

test("a changed sealed key is refused", () => {
  const sealed = sealKey("sk-test-abcdefgh");
  const parts = sealed.split(".");
  parts[3] = Buffer.from("tampered!").toString("base64url");
  assert.throws(() => openKey(parts.join(".")));
});

test("no sealing key means no sealing", () => {
  const keep = process.env.BYOK_SEAL_KEY;
  process.env.BYOK_SEAL_KEY = "";
  assert.throws(() => sealKey("sk-test-abcdefgh"));
  process.env.BYOK_SEAL_KEY = keep;
});
