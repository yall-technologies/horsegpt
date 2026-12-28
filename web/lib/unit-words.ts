// "1 scoop", "2 scoops", "40 bales": the unit as people say it for that many. Only whole words change; lb, oz and cc stay as they are.
const ONE = ["bag", "bale", "block", "bottle", "bucket", "can", "cup", "dose", "flake", "gallon", "gram", "kilogram", "milliliter", "ounce", "pack", "pound", "roll", "scoop", "syringe", "tablet", "ton", "tub", "tube"];
const MANY = new Map(ONE.map((w) => [w, `${w}s`]));
const SINGLE = new Map(ONE.map((w) => [`${w}s`, w]));

export function unitWord(n: number, unit: string | null | undefined): string {
  const u = (unit ?? "").trim(), swap = (Math.abs(n) === 1 ? SINGLE : MANY).get(u.toLowerCase());
  if (!swap) return u;
  return u.charAt(0) === u.charAt(0).toLowerCase() ? swap : swap.charAt(0).toUpperCase() + swap.slice(1);
}
/** "6 bale" as "6 bales", for an amount and a unit that came as one text. */
export function amountWords(text: string): string {
  const [n = "", ...unit] = text.trim().split(" ");
  return Number.isFinite(Number(n)) && n ? `${n} ${unitWord(Number(n), unit.join(" "))}`.trim() : text;
}
