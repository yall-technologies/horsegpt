"use server";
import { revalidatePath } from "next/cache";
import { addDays, isYmd, longDate, todayIn } from "@/lib/care-dates";
import { addBoardPlan, cancelInvoice, endBoardPlan, markInvoicePaid, runBoardBilling, sendInvoice } from "@/lib/data/invoices";
import { parseCents } from "@/lib/invoices";
import { getTz } from "@core/config/tz";

// Writes for the barn's billing screen. Each returns plain words the screen shows (and reads out).
// Row-level security and the database functions do the real checks (money access at that barn); these only give clear words.
export type BillResult = { ok: boolean; message: string } | null;
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const refresh = () => { revalidatePath("/barn/billing"); revalidatePath("/money/bills"); revalidatePath("/vet"); };

export async function runBillingAction(_: BillResult, f: FormData): Promise<BillResult> {
  try {
    const barn = str(f, "barn", 40), month = str(f, "month", 10);
    if (!isUuid(barn)) return { ok: false, message: "Pick a barn." };
    if (!isYmd(month)) return { ok: false, message: "Pick the month to bill." };
    const due = Math.min(60, Math.max(0, Number(str(f, "due", 3)) || 15));
    const r = await runBoardBilling(barn, `${month.slice(0, 7)}-01`, due);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: r.id === 0 ? "Nothing new to bill for that month. Add a board plan below, or mark an expense as billable to the client." : `Made or updated ${r.id} draft invoice${r.id === 1 ? "" : "s"}. Check them below, then send.` };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function addPlanAction(_: BillResult, f: FormData): Promise<BillResult> {
  try {
    const barn = str(f, "barn", 40), client = str(f, "client", 40), horse = str(f, "horse", 40);
    if (!isUuid(barn) || !isUuid(client)) return { ok: false, message: "Pick the client. They must be on your barn team as a client first." };
    if (!isUuid(horse)) return { ok: false, message: "Pick the horse." };
    const cents = parseCents(str(f, "amount", 14));
    if (cents == null) return { ok: false, message: "Type the monthly price as a number, like 650 or 650.00." };
    const today = todayIn(await getTz());
    const starts = str(f, "starts", 10) || today;
    if (!isYmd(starts)) return { ok: false, message: "Pick the day board starts." };
    const r = await addBoardPlan({ barn, animalId: horse, clientUserId: client, description: str(f, "description", 120) || "Monthly board", monthlyCents: cents, startsOn: starts });
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Board plan saved. It will be on the next monthly invoice." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function endPlanAction(_: BillResult, f: FormData): Promise<BillResult> {
  try {
    const id = str(f, "plan", 40);
    if (!isUuid(id)) return { ok: false, message: "That plan is gone." };
    const r = await endBoardPlan(id, todayIn(await getTz()));
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Board plan ended today. It won't be on later invoices." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function invoiceAction(_: BillResult, f: FormData): Promise<BillResult> {
  try {
    const id = str(f, "invoice", 40), what = str(f, "do", 12);
    if (!isUuid(id)) return { ok: false, message: "That invoice is gone." };
    const today = todayIn(await getTz());
    if (what === "send") {
      const due = str(f, "due", 10);
      const r = await sendInvoice(id, isYmd(due) ? due : null);
      if (!r.ok) return { ok: false, message: r.error };
      refresh();
      return { ok: true, message: str(f, "outside", 1) ? "Sent. This client has no account here: open it to print it." : "Sent. The client can see it under Money, then Bills, and pay online." };
    }
    if (what === "paid") {
      const on = str(f, "paid_on", 10) || today;
      if (!isYmd(on) || on > addDays(today, 1)) return { ok: false, message: "Pick the day you got the money. It can't be in the future." };
      const r = await markInvoicePaid(id, on);
      if (!r.ok) return { ok: false, message: r.error };
      refresh();
      return { ok: true, message: `Marked paid on ${longDate(on)} (cash or check).` };
    }
    if (what === "cancel" || what === "delete") {
      const r = await cancelInvoice(id, what === "delete");
      if (!r.ok) return { ok: false, message: r.error };
      refresh();
      return { ok: true, message: what === "delete" ? "Draft deleted." : "Invoice cancelled. The client no longer owes it." };
    }
    return { ok: false, message: "Pick what to do with this invoice." };
  } catch { return { ok: false, message: OFFLINE }; }
}
