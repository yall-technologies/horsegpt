import type { Draft } from "../draft.ts";
import { textField } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";

const NAME_MOST = 120;
const NAME = /\b[Ff]ollow (?:the horse )?["“]?(\p{Lu}[\p{L}\p{N}']*(?: (?:\p{Lu}[\p{L}\p{N}']*|of|the|N))*)["”]?(?: (?:on HorseGPT|for me|please))*[.!]*$/u;

function fill(draft: Draft): Args {
  const found = NAME.exec(draft.message.trim())?.[1] ?? null;
  const horse = textField(draft, "name", found, "What is the horse's full name?", NAME_MOST);
  if (/,| and | & /i.test(horse)) draft.ask("name", "One horse at a time. Which one first?");
  draft.take({ from: 0, to: draft.message.length });
  return { horse };
}

export const followHorse: Spec = {
  key: "follow_horse",
  asks: "Follow a horse",
  words: ["follow"],
  gate: (low) => /^(?:(?:can|could|will) you )?(?:please )?follow\b/.test(low) && !/\bup\b|\binstructions?\b|\bplan\b/.test(low),
  fill,
};
