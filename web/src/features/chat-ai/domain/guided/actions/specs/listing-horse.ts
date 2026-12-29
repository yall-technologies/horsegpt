// The horse in a horse ad. It must be said by name, or given in reply to "which one?". A relative is not the horse.
import { horsesIn } from "../../../../../../core/ai/guided/index.ts";
import type { Draft } from "../draft.ts";
import { everyHorse, horsesNamed, label, sayName } from "../horse.ts";

const WHICH = "Which one of your horses is this ad for? Say its name.";
const KIN_AFTER = /^(?:'s?)?\s+(?:[a-z]+ )?(?:foal|baby|mom|momma|mama|mother|dam|sire|dad|brother|sister|daughter|son|half)\b/;
const OWNS_YOUNG = /^'s?\s+(?:[a-z]+ )?(?:colt|filly)\b/;
const KIN_BEFORE = /\b(?:by|out of|son of|daughter of|sister to|brother to|like|than|(?:dam|sire|mom|dad|mother)(?: is)?:?)\s*$/;

export function listedHorse(draft: Draft): { horse: string; title: string } {
  const byName = horsesIn(draft.message, draft.horses).found;
  const reply = draft.reply("horse");
  const answer = reply ? everyHorse(reply.message, draft.horses).found : [];
  const named = horsesNamed(draft);
  const one = named.length === 1 ? named[0]! : draft.ask("horse", WHICH);
  const said = byName.filter((f) => f.horse.id === one.id);
  if (!answer.some((f) => f.horse.id === one.id)) {
    if (!said.length) draft.ask("horse", WHICH);
    const kin = said.some((f) => {
      // The possessive may sit inside what was read as the name ("Dusty's").
      const owned = /'s$/.test(draft.low.slice(f.from, f.to));
      const after = `${owned ? "'s" : ""}${draft.low.slice(f.to)}`;
      return KIN_AFTER.test(after) || OWNS_YOUNG.test(after) || KIN_BEFORE.test(draft.low.slice(0, f.from));
    });
    if (kin) draft.ask("horse", WHICH);
  }
  const record = draft.horses.find((h) => h.id === one.id);
  return { horse: sayName(draft, one), title: [label(one), record?.breed, record?.sex].filter(Boolean).join(" ") };
}
