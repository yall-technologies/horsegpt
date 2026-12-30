"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { change } from "../data/call";
import { cents, id, LOST, say, TEXT, text, type FormResult } from "../domain/form";

const SAID: Record<string, string> = {
  accept: "You said yes. Your deal is open.",
  counter: "Your price is sent.",
  decline: "You declined the offer.",
  take_back: "You took it back.",
};

export async function answerOffer(_: FormResult, f: FormData): Promise<FormResult> {
  const offer = id(f, "offer");
  const answer = text(f, "answer");
  if (!offer || !SAID[answer]) return say(false, LOST);
  const price = answer === "counter" ? cents(f, "price") : null;
  if (answer === "counter" && !price) return say(false, "Type your price in dollars, like 12500.");
  const r = await change("market_offer_answer", { p_offer: offer, p_answer: answer, p_cents: price, p_note: text(f, "note", TEXT.body) });
  if (!r.ok) return say(false, r.error);
  revalidatePath("/market/offers");
  // A counter replaces this row with a new one, so the word about it goes at the top of the page.
  if (answer === "counter") redirect("/market/offers?done=counter");
  // No deal came back: the seller is under 18 and their parent is asked first.
  if (answer === "accept" && !r.id) return say(true, "Your yes is saved. It's a deal once the seller's parent or guardian says yes. We told them.");
  return say(true, SAID[answer] ?? "");
}
