// Words for registry pedigrees, safe on the phone.
export function pathLabel(path: string): string {
  // "S" sire, "D" dam, "SD" sire's dam, etc.
  const words = path.split("").map((c) => (c === "S" ? "sire" : "dam"));
  if (words.length === 1) return words[0] === "sire" ? "Sire" : "Dam";
  return words.map((w, i) => (i === words.length - 1 ? w : `${w}'s`)).join(" ").replace(/^./, (m) => m.toUpperCase());
}
