"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import type { ActionResult } from "@/components/community/action-form";
import { ACTIONS, plainError } from "../domain/action-map";

// Runs one StatBook write from a form: the form names it in "do" (see domain/action-map.ts) and the page to refresh
// in "back". The database function checks who may and every rule; this only signs in and passes the fields.
export async function statbookAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await getMe())) return { ok: false, message: "Sign in first." };
  const spec = ACTIONS[String(f.get("do") ?? "")];
  if (!spec) return { ok: false, message: "That action isn't here." };
  const args = Object.fromEntries(Object.entries(spec.args).map(([k, read]) => [k, read(f)]));
  const sb = await supabaseServer();
  const { error } = spec.table ? await sb.from(spec.table as never).insert(args as never) : await sb.rpc(spec.fn as never, args as never);
  if (error) return { ok: false, message: plainError(error.message) };
  const back = String(f.get("back") ?? "");
  if (back.startsWith("/")) revalidatePath(back);
  return { ok: true, message: spec.done };
}
