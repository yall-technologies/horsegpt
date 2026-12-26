import "server-only";
import { looksLike, tagToken } from "../domain/tag-view";
import { lookAtCard } from "./look-at-card";

/** What a card's picture says, for the owner's own website. It is asked every time, so a closed card stops naming the horse. */
export async function cardWords(typed: string): Promise<{ title: string; horse: string; sub: string }> {
  const token = tagToken(typed);
  const card = token ? await lookAtCard(token, false) : null;
  if (!card || card === "down") return { title: "Horse card", horse: card ? "This card can't be shown right now" : "This card is closed", sub: "HorseGPT" };
  const parents = [card.sire, card.dam].filter(Boolean).join(" x ");
  return { title: card.barn_name || card.name, horse: parents || looksLike(card), sub: parents ? looksLike(card) : "Horse card" };
}
