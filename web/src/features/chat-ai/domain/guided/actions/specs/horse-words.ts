// Breeds, colors and sexes a message may name. A word outside these lists is asked about, never guessed.
type Word = { pattern: RegExp; value: string };
const plain = (values: string[]): Word[] => values.map((value) => ({ pattern: new RegExp(`\\b${value}\\b`), value }));

export const BREEDS: Word[] = [
  { pattern: /\b(?:american )?quarter horse\b|\b(?:aqha|qh)\b/, value: "Quarter Horse" },
  { pattern: /\b(?:american )?paint(?: horse)?\b|\bapha\b/, value: "Paint" },
  { pattern: /\b(?:appaloosa|appy)\b|\bapp(?= (?:mare|gelding|stallion|stud|filly|colt)\b)/, value: "Appaloosa" },
  { pattern: /\barabian\b/, value: "Arabian" },
  { pattern: /\bthoroughbred\b|\btb(?= (?:mare|gelding|stallion|stud|filly|colt)\b)/, value: "Thoroughbred" },
  { pattern: /\bmorgan\b/, value: "Morgan" },
  { pattern: /\bmustang\b/, value: "Mustang" },
  { pattern: /\b(?:tennessee )?walking horse\b/, value: "Tennessee Walking Horse" },
  { pattern: /\bwarmblood\b/, value: "Warmblood" },
  { pattern: /\bfriesian\b/, value: "Friesian" },
  { pattern: /\bhaflinger\b/, value: "Haflinger" },
];

export const COLORS: Word[] = [
  { pattern: /\bgrull[ao]\b/, value: "Grulla" },
  { pattern: /\bred roan\b/, value: "Red Roan" },
  { pattern: /\bblue roan\b/, value: "Blue Roan" },
  { pattern: /\bbay roan\b/, value: "Bay Roan" },
  { pattern: /\bbay\b/, value: "Bay" },
  { pattern: /\bsorrel\b/, value: "Sorrel" },
  { pattern: /\bchestnut\b/, value: "Chestnut" },
  { pattern: /\bblack\b/, value: "Black" },
  { pattern: /\bgr[ae]y\b/, value: "Gray" },
  { pattern: /\bpalomino\b/, value: "Palomino" },
  { pattern: /\bbuckskin\b/, value: "Buckskin" },
  { pattern: /\bdun\b/, value: "Dun" },
  { pattern: /\bcremello\b/, value: "Cremello" },
  { pattern: /\bwhite\b/, value: "White" },
  { pattern: /\bbrown\b/, value: "Brown" },
];

export const SEXES: Word[] = [...plain(["mare", "gelding", "stallion", "filly", "colt"]), { pattern: /\bstud\b/, value: "stallion" }];

/** A coat pattern said after the color goes with it: "sorrel tobiano". */
export const COAT = /\b(?:tobiano|overo|tovero|pinto|sabino)\b/;

/** Cattle and other stock are colored their own way. */
export const STOCK_COLORS: Word[] = [
  { pattern: /\bblack white ?face(?:d)?\b/, value: "Black white face" },
  { pattern: /\bred roan\b/, value: "Red roan" }, { pattern: /\bblue roan\b/, value: "Blue roan" },
  { pattern: /\bblack bald(?:y|ie)\b/, value: "Black baldy" },
  ...["black", "red", "white", "brindle", "brown", "tan", "yellow", "spotted", "gray", "roan", "brockle"].map((c) => ({ pattern: new RegExp(`\\b${c}\\b`), value: c[0]!.toUpperCase() + c.slice(1) })),
];
