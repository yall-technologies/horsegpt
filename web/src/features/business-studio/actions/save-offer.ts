"use server";
import { getTz } from "@core/config/tz";
import { send, told } from "@core/desk/call";
import { cents, id, maybe, text, ticked, whole } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { todayIn } from "@/lib/care-dates";
import { STUDIO_WORDS } from "../domain/words";

export async function saveOffer(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page");
  if (!page) return STALE;
  const kind = text(f, "kind"), percent = whole(f, "percent_off"), off = cents(f, "amount"), most = whole(f, "max_uses"), each = whole(f, "per_person");
  if (percent === "bad" || most === "bad" || each === "bad") return wrong("Type whole numbers, like 10.");
  if (off === "bad") return wrong("Type the dollars off like 25 or 25.50.");
  if (kind === "percent" && !percent) return wrong("How many percent off?");
  if (kind === "amount" && !off) return wrong("How many dollars off?");
  const code = text(f, "code").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z0-9]{4,16}$/.test(code)) return wrong("The code needs 4 to 16 letters or numbers.");
  // A new offer with no first day starts today on the owner's own clock, or on its last day when that is sooner.
  const offer = id(f, "offer"), ends = maybe(f, "ends_on"), today = todayIn(await getTz()), starts = maybe(f, "starts_on") ?? (offer ? null : ends && ends < today ? ends : today);
  const p = { title: text(f, "title"), details: maybe(f, "details"), kind, percent_off: percent, amount_cents: off, code, starts_on: starts, ends_on: ends, max_uses: most, per_person: each, followers_only: ticked(f, "followers_only") };
  return told(await send("offer_save", { p_page: page, p_offer: offer, p }, STUDIO_WORDS), "Saved. Members see it on your page.", "/business/studio");
}
