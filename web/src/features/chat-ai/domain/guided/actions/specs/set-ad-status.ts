import type { Draft } from "../draft.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { freeWords } from "./item-bits.ts";
import { marking } from "../gates.ts";
import { label } from "../horse.ts";

const SHOWN = 4;
const BEASTS = ["mare", "gelding", "stallion", "colt", "filly", "horse", "stud"];

/** "Mark the mare sold" with no horse ad: ask which horse, and mark nothing. */
function whichHorse(draft: Draft, words: string[]): void {
  const beast = words.find((w) => BEASTS.includes(w));
  if (!beast) return;
  const some = draft.horses.filter((h) => beast === "horse" || h.sex === (beast === "stud" ? "stallion" : beast));
  const names = (some.length ? some : draft.horses).map(label).join(" or ");
  draft.ask("ad", `I don't see an ad of yours for a ${beast}. Which ${beast} do you mean: ${names}? I haven't changed any ad.`);
}
const STATUS = [
  { value: "pending", pattern: /\b(?:sale )?pending\b/ },
  { value: "sold", pattern: /\bsold\b/ },
  { value: "withdrawn", pattern: /\b(?:take|took|pull)\b(?=.{0,60}\bdown\b)|\bwithdraw\b|\bpull\b(?=.{0,60}\b(?:ad|listing)\b)/ },
  { value: "active", pattern: /\bput\b(?=.{0,60}\bback\b)|\brelist\b|\breactivate\b/ },
];

function fill(draft: Draft): Args {
  const found = STATUS.filter((s) => draft.claimAll(s.pattern).length);
  if (found.length !== 1) draft.ask("extra", "Should the ad be marked sold, sale pending, taken down or put back up?");
  draft.claimAll(/\b(?:today|yesterday|tonight|last night|this morning|just|finally)\b/);
  draft.claimAll(/\b(?:take care of|handle|deal with)\b|\b(?:that|this)\b/);
  draft.claimAll(/\b(?:mark|change|set|put|back|up|down|ads?|listing|as|marketplace|is|now)\b/);
  const words = freeWords(draft, "ad");
  const ads = draft.records.ads;
  const hits = ads.filter((title) => words.every((w) => title.toLowerCase().includes(w)));
  if (hits.length !== 1) {
    if (!hits.length) whichHorse(draft, words);
    const list = (hits.length ? hits : ads).slice(0, SHOWN).map((t) => `"${t}"`).join(", ");
    draft.ask("ad", list ? `Which ad do you mean: ${list}?` : "I don't see any ads of yours. Which ad do you mean?");
  }
  return { ad: words.length ? words.join(" ") : hits[0]!, status: found[0]!.value };
}

export const setAdStatus: Spec = {
  key: "set_ad_status",
  asks: "Change one of my ads: sold, pending, take it down or put it back up",
  words: ["ad", "listing", "sold", "take down", "relist"],
  gate: (low) => (/\b(?:ads?|listing)\b/.test(low) || (marking(low) && /\bsold\b/.test(low))) && (STATUS.some((s) => s.pattern.test(low)) || /\bpause\b/.test(low)) && !/\bsearch\b|\bremind|\bgoals?\b|\bi sold\b/.test(low),
  needs: ["ads"],
  fill,
};
