"use server";
import { send, told } from "@core/desk/call";
import { cents, id, maybe, text, whole } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

export async function saveCamp(_: DeskResult, f: FormData): Promise<DeskResult> {
  const group = id(f, "group"), camp = id(f, "camp"), from = maybe(f, "from_on"), to = maybe(f, "to_on") ?? from;
  if (!group) return STALE;
  const places = whole(f, "places"), price = cents(f, "price"), title = text(f, "title");
  if (title.length < 2) return wrong("Give the camp a name.");
  if (!from || !to || to < from) return wrong("Pick the first day, and a last day that isn't before it.");
  if (places === "bad" || !places) return wrong("How many places? Type a whole number.");
  if (price === "bad") return wrong("Type the price like 25 or 25.50.");
  const p = { title, about: maybe(f, "about"), place: maybe(f, "place"), from_on: from, to_on: to, places, ages: maybe(f, "ages"), price_cents: price, bring: maybe(f, "bring"), status: text(f, "status") };
  const sent = await send<string>("club_camp_save", { p_group: group, p_camp: camp, p }, CLUB_WORDS);
  return told(sent, "Saved.", "/clubs", sent.ok && !camp ? `/clubs/${group}/camps/${sent.data}` : undefined);
}
