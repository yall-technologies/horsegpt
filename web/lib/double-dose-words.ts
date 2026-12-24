export type DoubleDose = { drug: string; first_by: string | null; first_at: string; second_by: string | null; second_at: string };

/** "Two doses of Bute: Ann at 7:00 AM and Bo at 7:20 AM." `when` writes a time the way the page does. */
export function doubleDoseWords(d: DoubleDose, when: (iso: string) => string): string {
  return `Two doses of ${d.drug} are on the record: ${d.first_by ?? "someone"} at ${when(d.first_at)} and ${d.second_by ?? "someone"} at ${when(d.second_at)}. Check with each other. If it was given twice, call your vet.`;
}
