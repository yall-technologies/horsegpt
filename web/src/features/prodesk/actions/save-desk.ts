"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text, whole } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { PRO_WORDS } from "../domain/words";

export async function saveDesk(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page"), trade = text(f, "trade"), minutes = whole(f, "minutes"), cycle = whole(f, "cycle");
  if (!page) return STALE;
  if (!trade) return wrong("Pick your kind of work.");
  if (minutes === "bad" || cycle === "bad") return wrong("Type whole numbers, like 45.");
  const r = await send("pro_desk_save", { p_page: page, p_trade: trade, p_license: maybe(f, "license"), p_home: maybe(f, "home"), p_minutes: minutes, p_cycle: cycle }, PRO_WORDS);
  return told(r, "Saved.", "/pro", `/pro?page=${page}`);
}
