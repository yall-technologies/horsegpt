"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { protectTool } from "../services/protect-tool";

const LABEL_MAX = 60; // matches sealed_keys.device_label

// Called by this device's code for sealed chats: publish the device's public key (never the private part), or send a
// locked box. The server stores the box as it is; it can't read the words.
export async function sealedAction(input: { tool: "key_add"; jwk: unknown; label: string } | { tool: "send"; thread: string; box: string; clientId: string }):
  Promise<{ id?: string; error?: string }> {
  if (input.tool === "key_add") {
    const r = await protectTool("key_add", { jwk: input.jwk, label: input.label.slice(0, LABEL_MAX) });
    return r.ok ? { id: typeof r.data === "string" ? r.data : undefined } : { error: r.error };
  }
  if (!isUuid(input.thread) || typeof input.box !== "string") return { error: "Reload the page and try again." };
  const r = await protectTool("sealed_send", { thread: input.thread, box: input.box, clientId: isUuid(input.clientId) ? input.clientId : null });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/messages/${input.thread}`);
  return { id: typeof r.data === "string" ? r.data : undefined };
}
