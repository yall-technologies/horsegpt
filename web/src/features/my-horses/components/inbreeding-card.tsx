import { pathLabel } from "@/lib/registry-words";
import { pct, type CrossAnalysis } from "@/lib/breeding/inbreeding";

const place = (side: "S" | "D", paths: string[]) => paths.map((p) => pathLabel(side + p)).join(", ");

/** How inbred this horse is, from the ancestors on file, and which horses are on both sides. */
export function InbreedingCard({ a, known, all }: { a: CrossAnalysis; known: number; all: number }) {
  return (
    <section aria-labelledby="inbreeding" className="grid gap-3" data-testid="inbreeding">
      <h2 id="inbreeding">Inbreeding</h2>
      <div className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
        <p className="text-[36px] font-bold leading-tight tabular-nums">{pct(a.coi)}</p>
        <p>{a.common.length ? "The horses below are on both the sire’s side and the dam’s side." : "No horse on file is on both sides of this pedigree."} {known} of {all} ancestors are on file{known < all ? ", so the real number can be higher" : ""}.</p>
        {a.common.length > 0 && (
          <ul className="divide-y divide-line">
            {a.common.map((c) => (
              <li key={c.name} className="py-2"><span className="font-semibold long-text">{c.name}</span>{c.share > 0 && <span className="tabular-nums"> adds {pct(c.share)}</span>}
                <span className="block text-[15px] text-muted">{place("S", c.sirePaths)}, and {place("D", c.damPaths).toLowerCase()}.</span></li>
            ))}
          </ul>
        )}
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">What does this number mean?</summary>
          <p>It&rsquo;s the chance that this horse got the same copy of a gene from both parents because they share an ancestor. For scale, a foal from a half brother and half sister is 12.5%, and from first cousins 6.25%. It&rsquo;s Wright&rsquo;s coefficient, counted only from the ancestors shown here.</p>
        </details>
      </div>
    </section>
  );
}
