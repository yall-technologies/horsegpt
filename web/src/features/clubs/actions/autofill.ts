"use server";
import { send, told } from "@core/desk/call";
import { id } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

export async function autofill(_: DeskResult, f: FormData): Promise<DeskResult> {
  const book = id(f, "project");
  if (!book) return STALE;
  const sent = await send<number>("club_autofill", { p_project: book }, CLUB_WORDS);
  const n = sent.ok ? sent.data : 0;
  return told(sent, n === 0 ? "Nothing new to bring in." : n === 1 ? "Brought in 1 line." : `Brought in ${n} lines.`, "/clubs");
}
