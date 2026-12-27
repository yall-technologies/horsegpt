"use server";
import { createHash, randomBytes } from "node:crypto";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

const KEY_BYTES = 32;
/** Makes the partner key a member was told they can have. Only its fingerprint is kept, so it shows one time and the screen isn't read again. */
export async function makeKey(_: FormResult, f: FormData): Promise<FormResult> {
  const ask = id(f, "id");
  if (!ask) return say(false, LOST);
  const key = `hgpt_${randomBytes(KEY_BYTES).toString("base64url")}`;
  return after(await runDoor("ag_key_make", { p_ask: ask, p_hash: createHash("sha256").update(key).digest("hex") }), `Copy this key now, it won't show again: ${key}`);
}
