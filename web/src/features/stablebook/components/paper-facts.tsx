import { SEXES, SPECIES, wordFor } from "@features/my-horses";
import { fmtDay } from "@/lib/care-dates";
import { Badge } from "@core/ui";
import { breedWords, parentWords, type BreedPapers, type PaperFacts } from "../domain/papers";

const day = (v: string | null) => (v?.includes("-") ? fmtDay(v) : v);

/** The horse as the paper records it. The printed sheet and the code check show the same lines. */
export function PaperFactsList({ facts: f, checked, breedPapers }: { facts: PaperFacts; checked: boolean; breedPapers: BreedPapers }) {
  const rows: [string, string | null][] = [["Kind of animal", wordFor(SPECIES, f.species)], ["Breed", f.breed], ["Sex", wordFor(SEXES, f.sex)], ["Color", f.color], ["Date foaled", day(f.foaled)], ["Markings", f.markings], ["Sire", f.sire], ["Dam", f.dam]];
  return (
    <div className="grid gap-3">
      <dl className="grid grid-cols-2 gap-x-5 gap-y-2">
        {rows.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[14px] text-muted">{label}</dt><dd className="font-semibold long-text">{value || "Not filled in"}</dd></div>)}
      </dl>
      <p><Badge tone={checked ? "ok" : "neutral"}>{parentWords(checked)}</Badge></p>
      <p>{breedWords(breedPapers)}</p>
    </div>
  );
}
