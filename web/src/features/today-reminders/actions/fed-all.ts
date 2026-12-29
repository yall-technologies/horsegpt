"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { feedBoard, feedTick } from "@/lib/data/barn";
import { OFFLINE } from "../domain/action-result";
import { OFF_NOTE, todayOn } from "../data/today-on";

const refresh = () => { for (const p of ["/barn", "/barn/feed", "/today", "/log"]) revalidatePath(p); };

export async function fedAllAction(): Promise<{ ok: boolean; message: string; count: number }> {
  try {
    if (!(await todayOn())) return { ok: false, message: OFF_NOTE, count: 0 };
    const today = todayIn(await getTz());
    const board = await feedBoard(today);
    if (board.state !== "ok") return { ok: false, message: "The feed board isn't switched on yet.", count: 0 };
    const todo = board.rows.filter((r) => !r.ticked);
    for (const r of todo) {
      const t = await feedTick(r.planId, today, true, true);
      if (!t.ok) return { ok: false, message: t.error, count: 0 };
    }
    refresh();
    return { ok: true, count: todo.length, message: todo.length ? `Ticked ${todo.length} feeding${todo.length === 1 ? "" : "s"}.` : "Everything was already ticked." };
  } catch {
    return { ok: false, message: OFFLINE, count: 0 };
  }
}
