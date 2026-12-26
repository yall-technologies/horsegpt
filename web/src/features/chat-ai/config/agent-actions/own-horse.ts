import "server-only";
import { callName } from "@/lib/data/care";
import { horseFor, isErr } from "./kit";

/** One of the member's horses, by what they called it, with the name to say back and its page. */
export async function ownHorse(said: string): Promise<{ id: string; call: string; page: string } | { error: string }> {
  const h = await horseFor(said);
  if (isErr(h)) return h;
  return h ? { id: h.id, call: callName(h), page: `/horses/a-${h.id}` } : { error: "Say which horse." };
}

/** What the member said, as the form the horse screens already check. */
export function formOf(said: Record<string, string | undefined>, many: Record<string, readonly string[]> = {}): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(said)) if (v) form.append(k, v);
  for (const [k, list] of Object.entries(many)) for (const v of list) form.append(k, v);
  return form;
}
