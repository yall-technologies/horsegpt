// Sealed chats (BarnLine B-070, pick B4): the words are locked on the phone and only the two people's devices can
// open them. Each device has its own P-256 key pair; the private part never leaves the device. A message is locked
// once with a fresh AES-GCM key, and that key is wrapped for every device key in the chat (ECDH between the sender's
// device key and each reader's public key). Web Crypto only, so it runs the same in the browser and in tests.
export type PublicJwk = { kty: "EC"; crv: "P-256"; x: string; y: string };
export type SealedKey = { id: string; jwk: PublicJwk };
type Wrapped = { iv: string; ct: string };
export type SealedBox = { v: 1; from: string; iv: string; ct: string; keys: Record<string, Wrapped> };

const ECDH = { name: "ECDH", namedCurve: "P-256" } as const;
const AES = { name: "AES-GCM", length: 256 } as const;
const IV_BYTES = 12;
const KEY_BYTES = 32;
const subtle = () => globalThis.crypto.subtle;

const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const iv = () => globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));

// A new device key pair. The private key can't be exported; only the public part (x, y) is ever sent.
export async function makeDeviceKeys(): Promise<{ privateKey: CryptoKey; publicJwk: PublicJwk }> {
  const pair = await subtle().generateKey(ECDH, false, ["deriveKey"]);
  const j = await subtle().exportKey("jwk", pair.publicKey);
  return { privateKey: pair.privateKey, publicJwk: { kty: "EC", crv: "P-256", x: String(j.x), y: String(j.y) } };
}

async function wrapKey(mine: CryptoKey, theirs: PublicJwk): Promise<CryptoKey> {
  const pub = await subtle().importKey("jwk", theirs, ECDH, false, []);
  return subtle().deriveKey({ name: "ECDH", public: pub }, mine, AES, false, ["encrypt", "decrypt"]);
}

// Locks text for every device key in the chat (the sender's own devices included, so they can read it later).
export async function seal(text: string, from: { id: string; privateKey: CryptoKey }, readers: SealedKey[]): Promise<string> {
  const content = globalThis.crypto.getRandomValues(new Uint8Array(KEY_BYTES));
  const cKey = await subtle().importKey("raw", content, AES, false, ["encrypt"]);
  const mIv = iv();
  const ct = await subtle().encrypt({ name: "AES-GCM", iv: mIv }, cKey, new TextEncoder().encode(text));
  const keys: Record<string, Wrapped> = {};
  for (const r of readers) {
    const k = await wrapKey(from.privateKey, r.jwk);
    const wIv = iv();
    keys[r.id] = { iv: b64(wIv), ct: b64(await subtle().encrypt({ name: "AES-GCM", iv: wIv }, k, content)) };
  }
  const box: SealedBox = { v: 1, from: from.id, iv: b64(mIv), ct: b64(ct), keys };
  return JSON.stringify(box);
}

export function readBox(raw: string): SealedBox | null {
  try {
    const b = JSON.parse(raw) as Partial<SealedBox>;
    return b.v === 1 && typeof b.from === "string" && typeof b.iv === "string" && typeof b.ct === "string" && b.keys && typeof b.keys === "object"
      ? (b as SealedBox) : null;
  } catch {
    return null;
  }
}

// Opens a box on this device, or returns null (not locked for this device, or the sender's key is gone).
export async function unseal(raw: string, me: { id: string; privateKey: CryptoKey }, senderJwk: PublicJwk | undefined): Promise<string | null> {
  const box = readBox(raw);
  const w = box?.keys[me.id];
  if (!box || !w || !senderJwk) return null;
  try {
    const k = await wrapKey(me.privateKey, senderJwk);
    const content = await subtle().decrypt({ name: "AES-GCM", iv: unb64(w.iv) }, k, unb64(w.ct));
    const cKey = await subtle().importKey("raw", content, AES, false, ["decrypt"]);
    const text = await subtle().decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, cKey, unb64(box.ct));
    return new TextDecoder().decode(text);
  } catch {
    return null;
  }
}
