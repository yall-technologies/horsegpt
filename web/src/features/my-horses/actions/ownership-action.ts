"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { toLines, type FormLine } from "../domain/share-lines";
import { ownershipTool } from "../services/ownership";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Shares screen (new table): send a change (owners' rows, plus one added by @handle, page web name, or a person's
// name), or say yes or no to a waiting one.
export async function ownershipAction(form: FormData) {
  const horse = String(form.get("horse") ?? "");
  const back = String(form.get("back") ?? "/horses");
  if (!UUID.test(horse) || !back.startsWith("/horses/")) return;
  const tool = String(form.get("tool") ?? "");
  if (tool === "sign") {
    const change = String(form.get("change") ?? "");
    if (UUID.test(change)) await ownershipTool("sign", { change, yes: form.get("yes") === "1" });
    revalidatePath(back);
    return;
  }
  const rows: FormLine[] = form.getAll("kind").map((k, i) => ({ kind: String(k), id: String(form.getAll("id")[i] ?? ""),
    name: String(form.getAll("name")[i] ?? ""), percent: String(form.getAll("percent")[i] ?? "") }));
  const add = String(form.get("add_who") ?? "").trim();
  if (add) {
    const found = add.startsWith("@") || !add.includes(" ") ? await ownershipTool("find", { words: add }) : null;
    const who = found?.ok ? found.data : null;
    rows.push(who ? { kind: who.kind, id: who.id, name: "", percent: String(form.get("add_percent") ?? "") }
      : { kind: "person", id: "", name: add, percent: String(form.get("add_percent") ?? "") });
  }
  const r = await ownershipTool("request", { kind: "horse", id: horse, lines: toLines(rows, form.get("joint") === "on"), note: String(form.get("note") ?? "") });
  redirect(`${back}${back.includes("?") ? "&" : "?"}${r.ok ? "sent=1" : `error=${encodeURIComponent(r.error)}`}`);
}
