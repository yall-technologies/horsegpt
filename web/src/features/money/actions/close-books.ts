"use server";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { dayIn, text, type Result } from "../domain/form";
import { bookForWrite } from "../services/book-for-write";
import { runSave } from "../services/run-save";

/** Closes through a day, or opens everything again when "open" is sent. */
export async function closeBooks(f: FormData): Promise<Result> {
  const open = text(f, "open") === "yes";
  const day = dayIn(f, "through");
  if (!open && !day) return { ok: false, message: "Pick the last day to close." };
  if (!open && day && day >= todayIn(await getTz())) return { ok: false, message: "Only days that are over can be closed." };
  const book = await bookForWrite(f);
  if (!book) return { ok: false, message: "You can look at these books but not change them." };
  return runSave("close books", async (sb) => {
    const { error } = await sb.rpc("money_close", { p_barn: book.barnId, p_through: open ? null : day });
    return { error, message: open ? "The books are open again." : "Closed." };
  });
}
