// Is this the same word with another ending? "stitches" and "stitched" are, "stall" and "stallion" are not.
/** Words of one family whose endings no rule gives. */
const FAMILIES = [
  "insured insurance insure insures insuring", "lame lameness", "sore soreness", "swell swelling swollen", "pregnant pregnancy preg", "injury injured injuries",
  "colic colicky colicked colicking", "infected infection infections", "treat treatment treatments", "allergy allergic allergies", "bit bite bitten bites", "bred breed breeding",
  "choke choked choking", "surgery surgeries surgical", "immunization immunizations immunized immunised immunisation immunisations",
].map((line) => new Set(line.split(" ")));
const LEAST = 3;

/** Every plain form the word could come from: "dropped" is "dropp", "drop" and "droppe". */
function plainForms(word: string): Set<string> {
  const bare = word.replace(/'s?$/, ""), out = new Set([bare]);
  for (const ending of ["s", "es", "ed", "ing"]) {
    if (!bare.endsWith(ending) || bare.length - ending.length < LEAST || (ending === "s" && bare.endsWith("ss"))) continue;
    const base = bare.slice(0, -ending.length);
    out.add(base);
    if (ending !== "s") { out.add(`${base}e`); out.add(base.replace(/([^aeiou])\1$/, "$1")); }
    if (/i$/.test(base) && ending !== "s") out.add(`${base.slice(0, -1)}y`);
  }
  return out;
}

export function sameWord(one: string, other: string): boolean {
  if (FAMILIES.some((f) => f.has(one.replace(/'s$/, "")) && f.has(other.replace(/'s$/, "")))) return true;
  const forms = plainForms(other);
  return [...plainForms(one)].some((f) => forms.has(f));
}
