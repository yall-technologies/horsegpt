// Laminitis and metabolic risk checklist. A simple score from signs and risk factors that adds up to one of four
// levels and says what to do next. It is NOT a diagnosis. Laminitis can cripple a horse in hours, so any sign of
// foot pain means call the vet. Pure logic: runs in the browser and in unit tests. The wording is ours.

export const LAMINITIS_SOURCES: { label: string; href: string }[] = [
  { label: "American Association of Equine Practitioners (AAEP): laminitis and founder", href: "https://aaep.org/horse-owners/" },
  { label: "Equine Endocrinology Group: Cushing's disease (PPID) and equine metabolic syndrome", href: "https://sites.tufts.edu/equineendogroup/" },
  { label: "University of Minnesota Extension: horse health", href: "https://extension.umn.edu/horse-health" },
];

export type Item = { id: string; label: string; hint?: string; points: number };

/** Signs of foot pain now. Any one of these means call the vet today. */
export const SIGNS: Item[] = [
  { id: "stance", label: "Stands rocked back, taking weight off the front feet", hint: "Often with the front feet stretched out in front.", points: 5 },
  { id: "reluctant", label: "Does not want to walk, turn or pick up a foot", points: 5 },
  { id: "pulse", label: "Strong, pounding pulse at the back of the fetlock", hint: "You can feel it with two fingers on the inside of the ankle.", points: 5 },
  { id: "heat", label: "Hooves feel hot", points: 4 },
  { id: "short", label: "Short, stilted steps, worse on hard ground or when turning", points: 4 },
  { id: "lying", label: "Lying down much more than usual", points: 3 },
  { id: "rings", label: "New rings or a dished look to the hoof wall", points: 2 },
  { id: "whiteline", label: "Widened white line or a stretched-looking hoof wall", points: 2 },
];

/** Things that raise the odds. They do not mean the horse has it. */
export const RISKS: Item[] = [
  { id: "past", label: "Has had laminitis before", points: 3 },
  { id: "ppid", label: "Has Cushing's disease (PPID) or is an older horse with a long, curly coat or a hard time shedding", points: 3 },
  { id: "ems", label: "Has equine metabolic syndrome or insulin resistance", points: 3 },
  { id: "cresty", label: "Cresty neck or fat pads (over the tail head, behind the shoulder)", points: 2 },
  { id: "heavy", label: "Overweight (body score 7 or more of 9)", points: 2 },
  { id: "grass", label: "On rich or lush grass now, or just moved to it (spring, fall after frost)", points: 2 },
  { id: "grain", label: "Got into grain or feed, or ate far more than usual", points: 3 },
  { id: "breed", label: "Pony, miniature, Morgan, Arabian, Paso Fino or another easy keeper", points: 1 },
  { id: "illness", label: "Recent colic, fever, retained placenta, or a bad infection", points: 2 },
  { id: "steroid", label: "Recent steroid shot or medicine", points: 1 },
  { id: "weight", label: "Hard ground, or standing on one leg because the other is hurt", points: 1 },
];

export type Level = "low" | "watch" | "high" | "now";
export type Result = { level: Level; score: number; signScore: number; riskScore: number; title: string; do: string[]; why: string };

export const DISCLAIMER = "This checklist is not a diagnosis. Only a vet can tell if a horse has laminitis. If you are worried, call your vet.";

const sum = (items: Item[], ids: Iterable<string>) => { const on = new Set(ids); return items.reduce((n, i) => n + (on.has(i.id) ? i.points : 0), 0); };

/** Score the ticked boxes. Pain signs weigh the most; any strong sign (or two small ones) sends you to the vet today. */
export function laminitisCheck(signs: Iterable<string>, risks: Iterable<string>): Result {
  const signIds = new Set(signs), riskIds = new Set(risks);
  const signScore = sum(SIGNS, signIds), riskScore = sum(RISKS, riskIds);
  const score = signScore * 2 + riskScore;
  const strong = SIGNS.some((s) => s.points >= 4 && signIds.has(s.id));
  if (strong || signScore >= 6) {
    return { level: "now", score, signScore, riskScore, title: "Call your vet now",
      why: "These signs can mean the hoof is hurting inside. Laminitis can get worse in hours.",
      do: ["Call your vet now and say you are worried about laminitis.", "Move your horse as little as you can. Do not force it to walk.",
        "Stand it on soft ground, such as deep sand or shavings, if it can be done without making it walk far.", "Take away all grain, rich hay and grass until your vet says otherwise.",
        "Do not give medicine unless your vet tells you to."] };
  }
  if (signScore >= 2 || (signScore > 0 && riskScore >= 4) || riskScore >= 8) {
    return { level: "high", score, signScore, riskScore, title: "Call your vet today",
      why: "One sign or a stack of risk factors is enough to have it looked at before it turns into foot pain.",
      do: ["Call your vet today and tell them what you ticked.", "Keep your horse off lush grass and away from grain.", "Check the digital pulse and hoof warmth twice a day and write it down.",
        "Ask about blood tests for insulin and Cushing's disease if they have not been done."] };
  }
  if (riskScore >= 4) {
    return { level: "watch", score, signScore, riskScore, title: "Higher risk: take steps now",
      why: "No signs of pain, but several things raise the odds. This is the time to act, before there is a problem.",
      do: ["Ask your vet about testing for insulin resistance and Cushing's disease.", "Limit lush grass: a grazing muzzle, a dry lot, or shorter turnout.",
        "Work toward a body score of 5 of 9 with the feed and exercise your vet suggests.", "Check feet and pulse a few times a week."] };
  }
  return { level: "low", score, signScore, riskScore, title: "Low risk from what you ticked",
    why: "No signs and few risk factors. Keep watching: signs can show up fast.",
    do: ["Keep checking feet and the pulse at the ankle now and then.", "Call your vet if your horse is suddenly sore, stands oddly, or won't move.", "Re-do this checklist when the grass changes or feed changes."] };
}
