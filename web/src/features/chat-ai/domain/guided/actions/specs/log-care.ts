import { CARE_KINDS } from "../../../../../../../lib/care-kinds.ts";
import { CARE_WORDS, LOOSE_WORDS, PRODUCTS, hasCareWord } from "../care-words.ts";
import type { Draft } from "../draft.ts";
import { careEvent } from "../gates.ts";
import { horseName } from "../horse.ts";
import { exact, replyNumber } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";

const MOST_WEEKS = 104, MOST_COST = 100_000, LEAST_BARE = 20;
// A person said by name as the one who did the work: "wade trimmed", "wade charged".
const WORKER = /(?:^|[.,;!]\s*)([a-z][a-z'-]+) (?=(?:trimmed|shod|floated|reset|charged|vaccinated)\b)/;
// The name only counts when the work is done to a horse, or money is charged: "hooves trimmed" names nobody.
const DID_IT = /^ (?:charged (?:me |us )?\$? ?\d|(?:trimmed|shod|floated|reset|vaccinated) (?:him|her|them|my|the)\b)/;
const NOT_A_NAME = /^(?:i|we|you|he|she|they|it|and|just|also|then|today|yesterday|finally|first|already|quickly|actually|so|well|got|was|been|had|man|guy|someone|somebody|nobody|myself|self|farrier|vet|teeth|feet|shoes|mare|gelding|horse|the|all|new|front|hind|.*ly)$/;
const DOSE = /\b(?:(?:a|one|half a) )?(?:tube|scoop)\b|\b\d+(?:\.\d+)? ?(?:ml|cc|mg|grams?|tubes?|scoops?)\b/;
const SPREAD = /\ball (?:4|four)(?: (?:feet|shoes))?\b|\b(?:4|four) (?:feet|shoes)\b|\ball around\b/;
const NOTE = /\bnote\b(?:[^:]{0,60}:|[^:]{0,40}\brecord that\b)\s*(\S.*)$/;
const NEXT = /\b(?:(?:and )?(?:the )?next (?:one )?(?:is )?(?:due )?(?:again )?|(?:and )?(?:is )?(?:due|again) (?:again |back )?)in (\d+|[a-z]+) weeks?\b/;
const AHEAD = /\b(?:will|going to|gonna|coming|upcoming|due|next|tomorrow|needs?|has to|have to|wants to)\b/;
const HAPPENED = /\b(?:got|had|did|was|came|gave|given|done|today|yesterday|last|ago|this morning|vaccinated|dewormed|wormed|trimmed|floated|shod|reset|threw|lost|changed|switched|saw)\b/;
const FARRIER = new Set(["trim", "reset", "new_shoes", "lost_shoe"]);
const MEDICINE = new Set(["medication", "vaccine", "deworm", "supplement"]);
const labelOf = (key: string) => CARE_KINDS.find((k) => k.key === key)?.label.toLowerCase() ?? key;

/** The one kind the message names. */
function kindIn(draft: Draft): string {
  const reply = draft.reply("kind");
  const answer = reply && new Set([...CARE_WORDS, ...PRODUCTS].filter((w) => w.pattern.test(reply.low)).map((w) => w.kind));
  const found = new Set<string>();
  const vetWasHere = draft.find(/\b(?:the )?vet (?:came(?: out)?|was (?:out|here))\b/).length > 0;
  for (const word of CARE_WORDS) if (draft.claimAll(word.pattern).length) found.add(word.kind);
  for (const product of PRODUCTS) if (product.pattern.test(draft.low)) found.add(product.kind);
  // "The vet came out and gave shots" is one record, the shots.
  if (vetWasHere && found.size > 1) found.delete("vet_visit");
  const loose = LOOSE_WORDS.filter((word) => draft.claimAll(word.pattern).length);
  if (answer?.size === 1) return [...answer][0]!;
  if (found.size > 1) draft.ask("kind", `Those are separate records: ${[...found].map(labelOf).join(" and ")}. Which one first?`);
  const one = [...found][0];
  const other = loose.find((word) => word.kinds[0] !== "vet_visit" && (!one || !word.kinds.includes(one)));
  if (other) draft.ask("kind", one ? `Is that two things? ${other.ask} Which one should I save first?` : other.ask);
  return one ?? draft.ask("kind", "What kind of record is it, such as a vet visit, shots or a trim?");
}

/** Vaccine, dewormer or medicine names said together, as the member wrote them. */
function productIn(draft: Draft): string | undefined {
  const hits = PRODUCTS.flatMap((p) => draft.claimAll(p.pattern)).sort((a, b) => a.from - b.from);
  const first = hits[0], last = hits[hits.length - 1];
  if (!first || !last) return undefined;
  const joined = hits.every((h, i) => i === 0 || /^(?:\s|,|and|&|\/)*$/i.test(draft.message.slice(hits[i - 1]!.to, h.from)));
  return joined ? draft.message.slice(first.from, last.to) : draft.ask("extra", "Those are separate medicines. Send me one at a time.");
}

function costIn(draft: Draft, giver: string | undefined): number | undefined {
  const given = replyNumber(draft, "cost");
  const said = draft.numbers().filter((n) => n.unit === "money" || (n.unit === null && /\b(?:cost|paid|charged)(?: (?:me|us|was))?\s*\$?$/.test(draft.low.slice(0, n.from))));
  // "dr kemp floated him today 150": a bare sum that closes the line, after who did the work.
  const last = draft.numbers().find((n) => n.unit === null && n.value >= LEAST_BARE && !draft.message.slice(n.to).replace(/[.!\s]/g, ""));
  if (!said.length && giver && last) said.push(last);
  draft.take(...said);
  draft.claimAll(/\b(?:cost|costed|paid|charged)\b/);
  if (given === undefined && said.length > 1) draft.ask("cost", "I see more than one amount. What did it cost?");
  if (given === undefined && said[0]) exact(draft, said[0], "cost");
  const cost = given ?? said[0]?.value;
  if (cost !== undefined && cost > MOST_COST) draft.ask("cost", "That cost looks too big. What did it cost?");
  return cost;
}

function fill(draft: Draft): Args {
  const note = draft.find(NOTE)[0]?.part(1);
  if (note) draft.take(note);
  draft.claimAll(/\bnote\b(?= (?:for|on|about)\b)/);
  if (note) return { horse: horseName(draft, true), kind: "note", date: dayIn(draft, "past"), findings: note.text };

  const next = draft.claim(NEXT);
  const weeks = next && draft.reply("next") === null ? Number(next.part(1)!.low) : replyNumber(draft, "next");
  if (next && (!weeks || !Number.isInteger(weeks) || weeks > MOST_WEEKS)) draft.ask("next", "In how many weeks is the next one due?");
  if (draft.find(AHEAD).length) draft.ask("extra", "Is that coming up, or did it already happen? Say \"remind me\" for something coming up, or \"log\" with the day it happened.");
  if (/\b(?:add|put|set)\b/.test(draft.low) && !HAPPENED.test(draft.low) && draft.reply("happened")?.low.match(/^\s*(?:yes|yep|yeah|it did|already)\b/) === undefined) {
    draft.ask("happened", "Has that already happened? If it is coming up, ask me to put it on your calendar.");
  }
  const horse = horseName(draft, true);
  const date = dayIn(draft, "past", { question: "What day did it happen?" });
  const doctor = draft.claim(/\b(?:by |from )?(dr(?:\. ?| )[a-z][a-z'-]+)/)?.part(1)?.text;
  const giver = doctor ?? workerIn(draft);
  draft.claimAll(/\b(?:came|come|went) back\b/);
  // "Drawn", "pulled" and "sent off" are how a test was done, not what it found.
  if (/\b(?:coggins|blood ?work|blood|fecal)\b/.test(draft.low)) draft.claimAll(/\b(?:blood (?:was |got )?(?=drawn|pulled|taken)|(?:drew|pulled|took) blood|(?:and )?(?:sent|mailed|shipped)(?: it)?(?: (?:off|in|out))?(?: to the lab)?|drawn|drew|pulled|taken)\b/);
  const product = productIn(draft);
  const kind = kindIn(draft);
  const dose = MEDICINE.has(kind) ? draft.claimAll(new RegExp(DOSE.source)).map((d) => d.text).join(", ") || undefined : undefined;
  // "got her feet trimmed": the kind already says it was the feet.
  if (FARRIER.has(kind)) draft.claimAll(/\b(?:feet|hooves)\b/);
  const findings = draft.claim(SPREAD)?.text;
  return { horse, kind, date, product, dose, given_by: giver, cost: costIn(draft, giver), next_in_weeks: weeks, findings };
}

function workerIn(draft: Draft): string | undefined {
  const names = draft.horses.flatMap((h) => [h.name, h.barnName ?? ""]).filter(Boolean).map((n) => n.toLowerCase());
  const toHorse = (after: string) => DID_IT.test(after) || names.some((n) => new RegExp(`^ (?:trimmed|shod|floated|reset|vaccinated) ${n}`).test(after));
  const hit = draft.find(WORKER).find((h) => !NOT_A_NAME.test(h.part(1)!.low) && toHorse(draft.low.slice(h.part(1)!.to)));
  const name = hit?.part(1);
  if (name) draft.take(name);
  return name?.text;
}

export const logCare: Spec = {
  key: "log_care",
  asks: "Save shots, farrier, vet or other care that already happened",
  words: ["log", "shots", "farrier", "vet", "wormed", "coggins", "teeth", "record"],
  gate: (low) => careEvent(low) || (NOTE.test(low) && !/\b(?:remind|calendar|ride|goal)\b/.test(low.split(/:| that /)[0]!) && !hasCareWord(low.split(/:| that /)[0]!)),
  notes: { key: "findings", most: 1000 },
  fill,
};
