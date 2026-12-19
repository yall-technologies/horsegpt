// Seals a member's AI key with AES-256-GCM before it leaves the server. Format: v1.<iv>.<tag>.<ciphertext> (base64url).
// The sealing key is BYOK_SEAL_KEY (32 bytes, base64), kept in the host's secret settings and 1Password, never in code.
// With no valid sealing key, BYOK is off (no save, no use), never a weaker fallback. Server code only (node:crypto).
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const KEY_BYTES = 32;
const IV_BYTES = 12;
const ALGO = "aes-256-gcm";
const VERSION = "v1";

export class SealKeyMissing extends Error {}

function sealKeyBytes(): Buffer {
  const key = Buffer.from(process.env.BYOK_SEAL_KEY ?? "", "base64");
  if (key.length !== KEY_BYTES) throw new SealKeyMissing("BYOK_SEAL_KEY is not set (32 bytes, base64).");
  return key;
}

export function sealKey(plain: string): string {
  const iv = randomBytes(IV_BYTES);
  const c = createCipheriv(ALGO, sealKeyBytes(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [VERSION, iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function openKey(sealed: string): string {
  const [v, iv, tag, body] = sealed.split(".");
  if (v !== VERSION || !iv || !tag || !body) throw new Error("Unknown sealed key format");
  const d = createDecipheriv(ALGO, sealKeyBytes(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
}
