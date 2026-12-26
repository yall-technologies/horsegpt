"use server";
import { getTz } from "@core/config/tz";
import { send, told } from "@core/desk/call";
import { id, maybe, text, ticked } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { todayIn } from "@/lib/care-dates";
import { PAY_HOWS } from "../domain/kinds";
import { CLUB_WORDS } from "../domain/words";

/** Marks a due paid, puts it back to unpaid, or drops one that hasn't been paid. */
export async function markDue(_: DeskResult, f: FormData): Promise<DeskResult> {
  const due = id(f, "due"), step = text(f, "step");
  if (!due) return STALE;
  const paid = step === "paid" ? maybe(f, "paid_on") ?? todayIn(await getTz()) : null;
  const how = step === "paid" ? PAY_HOWS.find((h) => h.code === text(f, "how"))?.name ?? null : null;
  const drop = step === "drop" && ticked(f, "sure");
  if (step === "drop" && !drop) return { ok: false, message: "Tick the box to drop it." };
  const done = drop ? "Dropped." : paid ? "Marked paid." : "Marked not paid.";
  return told(await send("club_dues_mark", { p_due: due, p_paid: paid, p_how: how, p_drop: drop }, CLUB_WORDS), done, "/clubs");
}
