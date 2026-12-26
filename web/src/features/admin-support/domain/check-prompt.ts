const LONGEST = 50_000;
const PLACE = /\{\{(\w+)\}\}/g;

/** The {{places}} the app fills in, each once, in a steady order. */
export const placesIn = (text: string): string[] => [...new Set([...text.matchAll(PLACE)].map((m) => m[1]!))].sort();

/** Why this wording can't be saved, or null. Every place must stay: the app stops on one it doesn't know. */
export function promptProblem(text: string, current: string): string | null {
  const said = text.trim();
  if (!said) return "This one can't be empty.";
  if (said.length > LONGEST) return `Keep it to ${LONGEST.toLocaleString("en-US")} characters.`;
  const wanted = placesIn(current), has = placesIn(said);
  const gone = wanted.filter((p) => !has.includes(p)), added = has.filter((p) => !wanted.includes(p));
  if (gone.length) return `Keep ${gone.map((p) => `{{${p}}}`).join(", ")} in the text: the app fills it in.`;
  if (added.length) return `Take out ${added.map((p) => `{{${p}}}`).join(", ")}: the app has nothing to put there.`;
  return null;
}
