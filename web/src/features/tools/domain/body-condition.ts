// Body condition score (Henneke 1 to 9). Henneke DR, Potter GD, Kreider JL, Yeates BF. "Relationship between condition score, physical
// measurements and body fat percentage in mares." Equine Veterinary Journal 1983;15(4):371-372. The descriptions are our own plain-words
// summary of the six areas the scale looks at (neck, withers, loin, tailhead, ribs, behind the shoulder).
export const HENNEKE: { score: number; name: string; looks: string; advice: string }[] = [
  { score: 1, name: "Poor", looks: "Extremely thin. Spine, ribs, tailhead, hip and pin bones stick out. Bone structure of withers, shoulders and neck easy to see. No fat anywhere.", advice: "Call your vet today. A horse this thin needs a feeding plan made with a vet." },
  { score: 2, name: "Very thin", looks: "Thin, little fat over the spine. Ribs, tailhead, hip and pin bones stand out. Withers, shoulders and neck faintly show bone.", advice: "Talk to your vet about weight gain and rule out teeth, worms or illness." },
  { score: 3, name: "Thin", looks: "Fat about halfway up the spine bumps. Ribs easy to see with a little fat over them. Tailhead sticks out but single bones can't be seen. Hip bones rounded.", advice: "Add calories slowly and check teeth and worm control." },
  { score: 4, name: "Moderately thin", looks: "Slight ridge along the back. Faint outline of ribs. Some fat felt around the tailhead. Withers, shoulders and neck not obviously thin.", advice: "A little more feed or forage, then score again in a month." },
  { score: 5, name: "Moderate (ideal for most)", looks: "Back is level. Ribs can't be seen but are easy to feel. Fat around the tailhead feels spongy. Withers rounded, shoulders and neck blend smoothly into the body.", advice: "Keep doing what you're doing." },
  { score: 6, name: "Moderately fleshy", looks: "May have a slight crease down the back. Fat over the ribs feels spongy. Soft fat around the tailhead. Fat starting along the sides of the withers, behind the shoulders and along the neck.", advice: "Fine for many hard-working or breeding horses. Watch it doesn't creep up." },
  { score: 7, name: "Fleshy", looks: "May have a crease down the back. Single ribs can be felt, but with clear fat between them. Soft fat around the tailhead, along the withers, behind the shoulders and along the neck.", advice: "Cut back rich feed and add exercise. Ask your vet about the risk of laminitis." },
  { score: 8, name: "Fat", looks: "Crease down the back. Ribs hard to feel. Very soft fat around the tailhead. Withers and area behind the shoulders filled with fat. Neck noticeably thick. Fat on the inner thighs.", advice: "Talk to your vet: a weight-loss plan lowers the risk of laminitis and metabolic problems." },
  { score: 9, name: "Extremely fat", looks: "Obvious crease down the back. Patchy fat over the ribs. Bulging fat around the tailhead, along the withers, behind the shoulders and along the neck. Inner thighs may rub together. Flank filled in flush.", advice: "Call your vet. This is a serious health risk." },
];
/** Too thin or too fat to leave (bad), worth watching (warn), or fine (ok). */
const TONE: Record<string, "bad" | "warn"> = { Poor: "bad", "Very thin": "bad", Thin: "bad", "Moderately thin": "warn", Fleshy: "warn", Fat: "bad", "Extremely fat": "bad" };
export const conditionTone = (name: string): "bad" | "warn" | "ok" => TONE[name] ?? "ok";
