"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { isId } from "../domain/is-id";
import { problemIn, type PaperProblem } from "../domain/library";
import { readQueueLater } from "../services/read-queue-later";
import { FIELD } from "../config/limits";

// What a member does to one of their own files. The database checks who they are on every one of these.
export type PaperResult = { ok: true } | { ok: false; why: PaperProblem };
type Answer = { data?: unknown; error: { message: string } | null };

async function run(id: string, call: (sb: Awaited<ReturnType<typeof supabaseServer>>) => PromiseLike<Answer>, after?: () => Promise<void>): Promise<PaperResult> {
  if (!isId(id)) return { ok: false, why: "gone" };
  const { data, error } = await call(await supabaseServer());
  if (error) { console.error("[uploads] paper change:", error.message); return { ok: false, why: problemIn(error.message) }; }
  if (Array.isArray(data) && !data.length) return { ok: false, why: "gone" };
  await after?.();
  revalidatePath("/uploads", "layout");
  revalidatePath("/horses", "layout");
  return { ok: true };
}

const change = async (id: string, to: Record<string, unknown>) => {
  const sb = await supabaseServer();
  const me = (await sb.auth.getUser()).data.user?.id;
  return me ? run(id, (db) => db.from("uploads").update(to).eq("id", id).eq("owner_id", me).select("id")) : { ok: false as const, why: "gone" as const };
};

export async function renamePaperAction(id: string, name: string): Promise<PaperResult> { return change(id, { title: name.trim().slice(0, FIELD.line) || null }); }
export async function pinPaperAction(id: string, on: boolean): Promise<PaperResult> { return change(id, { pinned_at: on ? new Date().toISOString() : null }); }
export async function movePaperAction(id: string, horse: string | null): Promise<PaperResult> {
  return horse !== null && !isId(horse) ? { ok: false, why: "gone" } : change(id, { animal_id: horse });
}
/** Who sees a file: only me, the team of one of my barns, or every member. */
export async function whoSeesPaperAction(id: string, who: "private" | "team" | "members", barn: string | null): Promise<PaperResult> {
  if (!["private", "team", "members"].includes(who) || (who === "team" && !isId(barn))) return { ok: false, why: "gone" };
  return change(id, { visibility: who, barn_id: who === "team" ? barn : null });
}
export async function trashPaperAction(id: string): Promise<PaperResult> { return run(id, async (sb) => ({ error: (await sb.rpc("upload_undo", { p_upload: id })).error })); }
export async function restorePaperAction(id: string): Promise<PaperResult> { return run(id, (sb) => sb.rpc("upload_restore", { p_upload: id }), readQueueLater); }
export async function readPaperAgainAction(id: string): Promise<PaperResult> { return run(id, (sb) => sb.rpc("upload_reread", { p_upload: id }), readQueueLater); }
export async function typePaperAction(id: string, kind: string): Promise<PaperResult> { return run(id, (sb) => sb.rpc("upload_type_lines", { p_upload: id, p_kind: kind.slice(0, FIELD.id) })); }
