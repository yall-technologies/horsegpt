"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "../domain/is-uuid";
import { protectTool } from "../services/protect-tool";

// Protection forms: the chat's disappearing timer (hours, or Off), my tighter protection, Start a sealed chat (opens it)
// and Remove a device key. The database checks every rule, including the minor rule.
export async function protectAction(form: FormData) {
  const tool = String(form.get("tool") ?? "");
  const thread = String(form.get("thread") ?? "");
  if (tool === "timer" && isUuid(thread)) {
    const h = Number(form.get("hours"));
    await protectTool("timer", { thread, hours: Number.isInteger(h) && h > 0 ? h : null });
    revalidatePath(`/messages/${thread}`);
    return;
  }
  if (tool === "tight") {
    await protectTool("tight", { on: form.get("on") === "1" });
    revalidatePath("/messages/settings");
    return;
  }
  if (tool === "key_revoke") {
    const key = String(form.get("key") ?? "");
    if (isUuid(key)) await protectTool("key_revoke", { key });
    revalidatePath("/messages/settings");
    return;
  }
  const user = String(form.get("user") ?? "");
  if (tool === "sealed_open" && isUuid(user)) {
    const r = await protectTool("sealed_open", { user });
    if (r.ok && r.data) redirect(`/messages/${r.data}`);
    if (!r.ok && isUuid(thread)) redirect(`/messages/${thread}?sealed=${encodeURIComponent(r.error)}`);
  }
}
