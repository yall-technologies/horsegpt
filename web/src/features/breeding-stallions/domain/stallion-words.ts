export const WEEK_DAYS = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]] as const;
export const TAG_RULES = [
  ["anyone", "Anyone can tag him. Posts show right away and I can hide them."],
  ["approve", "I approve each post before it shows."],
  ["nobody", "Only his owner's posts show."],
] as const;
export type TagRule = (typeof TAG_RULES)[number][0];
export const isTagRule = (v: string): v is TagRule => TAG_RULES.some(([k]) => k === v);

const NOON = 12;
/** 10 as "10 AM", 0 as "midnight". */
export const hourWords = (hour: number) => (hour === 0 ? "midnight" : hour === NOON ? "noon" : `${hour % NOON} ${hour < NOON ? "AM" : "PM"}`);
/** "Collected Monday, Wednesday and Friday. Order by 10 AM that day." */
export function shippingWords(days: string[], cutoff: number): string | null {
  const names = WEEK_DAYS.filter(([k]) => days.includes(k)).map(([, name]) => name);
  if (!names.length) return null;
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `Collected ${list}. Order by ${hourWords(cutoff)} that day.`;
}
