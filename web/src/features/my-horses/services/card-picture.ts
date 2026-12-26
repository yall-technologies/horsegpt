import "server-only";
import { sharePicture } from "@/lib/share-picture";
import { looksLike, tagToken } from "../domain/tag-view";
import { lookAtCard } from "./look-at-card";

/** A card as one picture, for the owner's own website. It asks every time, so a closed card stops showing the horse. */
export async function cardPicture(_: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  const token = tagToken((await params).token);
  const card = token ? await lookAtCard(token, false) : null;
  if (!card || card === "down") return sharePicture({ title: "Horse card", line: card ? "This card can't be shown right now" : "This card is closed", sub: "HorseGPT" });
  const parents = [card.sire, card.dam].filter(Boolean).join(" x ");
  return sharePicture({ title: card.barn_name || card.name, line: parents || looksLike(card), sub: parents ? looksLike(card) : "Horse card" });
}
