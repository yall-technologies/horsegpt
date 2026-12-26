// The details a member copies into another show's own entry form.
export type HandOffFacts = { rider: string; horse: string; className: string; show: string; dates: string; registration?: string | null; foalYear?: number | null };
export type HandOffLine = { label: string; value: string };

/** One line for each detail that is known, in the order an entry form asks. */
export function handOffLines(f: HandOffFacts): HandOffLine[] {
  const all: [string, string][] = [
    ["Rider", f.rider], ["Horse", f.horse], ["Class", f.className], ["Show", f.show], ["Dates", f.dates],
    ["Registration number", f.registration ?? ""], ["Foal year", f.foalYear ? String(f.foalYear) : ""],
  ];
  return all.flatMap(([label, value]) => (value.trim() ? [{ label, value: value.trim() }] : []));
}
export const handOffText = (lines: HandOffLine[]) => lines.map((l) => `${l.label}: ${l.value}`).join("\n");
/** Only a web address may be opened from here. */
export const webAddress = (url: string | null | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);
