"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { liveNumbers } from "@core/policy/live";
import { LENT_NOTE_MAX, PHONE_MAX, WHO_MAX, dayCount, lentShows } from "../domain/access-words";
import { accessTool } from "../services/access-tool";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// S12 "Lend card": to a member by @name or as a link, for some days, showing only what the owner ticks; or end one.
export async function lentCardAction(form: FormData) {
  const horse = String(form.get("horse") ?? "");
  const back = String(form.get("back") ?? "");
  if (!UUID.test(horse) || !back.startsWith("/horses/")) return;
  if (form.get("tool") === "end") {
    const card = String(form.get("card") ?? "");
    const r = UUID.test(card) ? await accessTool("end", { horse, card }) : { ok: false as const, error: "" };
    revalidatePath(back);
    redirect(`${back}?${r.ok ? "done=ended" : `error=${encodeURIComponent(r.error || "That didn't save.")}`}#lend`);
  }
  const who = String(form.get("who") ?? "").trim().slice(0, WHO_MAX);
  const r = await accessTool("lend", { horse, who: who.startsWith("@") ? who : undefined, label: who.startsWith("@") ? null : who || null,
    days: dayCount(form.get("days"), (await liveNumbers(["my_horses_lent_card_most_days"] as const)).my_horses_lent_card_most_days), shows: lentShows(form.getAll("shows")),
    phone: String(form.get("phone") ?? "").trim().slice(0, PHONE_MAX) || null, notes: String(form.get("notes") ?? "").trim().slice(0, LENT_NOTE_MAX) || null });
  revalidatePath(back);
  redirect(`${back}?${r.ok ? `done=lent&card=${r.token}` : `error=${encodeURIComponent(r.error)}`}#lend`);
}
