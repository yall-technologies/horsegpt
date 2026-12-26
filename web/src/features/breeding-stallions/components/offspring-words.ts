/** A mare's page says "her" and "dam"; a stallion's says "him" and "sire". */
export function parentWords(sex: string | null | undefined) {
  const mare = sex === "mare" || sex === "filly";
  return mare ? { them: "her", their: "her", side: "dam", other: "Sire", He: "Her" } : { them: "him", their: "his", side: "sire", other: "Dam", He: "His" };
}
export type ParentWords = ReturnType<typeof parentWords>;
