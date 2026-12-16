"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { feedBoard, feedTick } from "@/lib/data/barn";
import { parseFor, quickContext, saveDraft, undoDraft, type SavedDraft } from "@/lib/data/quick-log";

// Quick log writes. Save re-reads the sentence on the server (nothing the browser sends is trusted as a draft), then saves it through
// the same data functions the full forms use. Undo removes exactly what Save made.
export type LogResult = SavedDraft | null;
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const refresh = () => { for (const p of ["/today", "/barn", "/barn/feed", "/barn/checklists", "/care", "/calendar", "/money", "/health", "/barn/billing"]) revalidatePath(p); revalidatePath("/care/[horseId]", "page"); };

export async function saveQuickLogAction(q: string, horseId: string | null): Promise<SavedDraft> {
  try {
    const { ctx, result } = await parseFor(String(q ?? "").slice(0, 600), horseId);
    if (!result.ok) return { ok: false, error: result.message };
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
    const proto = h.get("x-forwarded-proto") ?? "https";
    const r = await saveDraft(result.draft, ctx, { shareUrl: (t) => `${proto}://${host}/api/care-share/${encodeURIComponent(t)}` });
    if (r.ok) refresh();
    return r;
  } catch { return { ok: false, error: OFFLINE }; }
}

export async function undoQuickLogAction(undo: string): Promise<{ ok: boolean; message: string }> {
  try {
    const r = await undoDraft(undo);
    if (r.ok) refresh();
    return r.ok ? { ok: true, message: "Undone. It's gone." } : { ok: false, message: r.error };
  } catch { return { ok: false, message: OFFLINE }; }
}

/** "Fed all": tick every feeding on today's board that is not ticked yet. */
export async function fedAllAction(): Promise<{ ok: boolean; message: string; count: number }> {
  try {
    const ctx = await quickContext();
    const board = await feedBoard(ctx.today);
    if (board.state !== "ok") return { ok: false, message: "The feed board isn't switched on yet.", count: 0 };
    const todo = board.rows.filter((r) => !r.ticked);
    for (const r of todo) {
      const t = await feedTick(r.planId, ctx.today, true, true);
      if (!t.ok) return { ok: false, message: t.error, count: 0 };
    }
    refresh();
    return { ok: true, count: todo.length, message: todo.length ? `Ticked ${todo.length} feeding${todo.length === 1 ? "" : "s"}.` : "Everything was already ticked." };
  } catch { return { ok: false, message: OFFLINE, count: 0 }; }
}
