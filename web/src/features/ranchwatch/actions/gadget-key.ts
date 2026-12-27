"use server";
import { createHash, randomBytes } from "node:crypto";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, ticked, type FormResult } from "@core/forms/read";
import { readLiveFlag } from "@core/policy/live-flag";

const KEY_BYTES = 32;
/** Makes a new key for a gadget, or turns the old one off. Only the key's fingerprint is kept, so it shows one time. */
export async function gadgetKey(_: FormResult, f: FormData): Promise<FormResult> {
  const device = id(f, "id"), off = ticked(f, "off");
  if (!device) return say(false, LOST);
  if (!off && !(await readLiveFlag("ranch_gadget_posts"))) return say(false, "That isn't switched on right now.");
  const key = `ranch_${randomBytes(KEY_BYTES).toString("base64url")}`;
  const r = await runDoor("ranch_gadget_key", { p_device: device, p_hash: off ? null : createHash("sha256").update(key).digest("hex") });
  return after(r, off ? "The key is off. The gadget can't send readings now." : `Copy this key now, it won't show again: ${key}`, ...(off ? ["/ranch/watch/[id]"] : []));
}
