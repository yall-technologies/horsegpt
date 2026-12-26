import { SourceLink } from "@/components/stallions/bits";
import type { StallionPage } from "@/lib/data/stallions";
import { dayLabel, parseDueDate } from "@/lib/incentives";
import { ErrorState } from "@core/ui/error-state";

const dateText = (s: string | null) => {
  const iso = parseDueDate(s);
  return iso ? dayLabel(iso) : s ?? "";
};

export function PublicStallionInFoal({ s }: { s: StallionPage }) {
  return (
    <section aria-labelledby="foal-h" className="grid gap-3">
      <h2 id="foal-h">Mares sold in foal to him</h2>
      {s.inFoalState === "error" ? <ErrorState title="In-foal sales can't be read right now" body="Try again in a minute." />
        : !s.inFoal.length ? <p className="rounded-[14px] border border-line bg-card px-4 py-3 text-muted">None on file{s.inFoalState === "missing" ? " yet: this part isn't switched on" : ""}.</p>
        : (
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {s.inFoal.map((f, i) => (
              <li key={`${f.mare}-${i}`} className="grid gap-0.5 px-4 py-3 md:px-5">
                <p className="font-semibold long-text">{f.mare}</p>
                <p className="text-[15px] text-muted">{[f.sale_name, f.sale_date ? dateText(f.sale_date) : null, f.hip ? `Hip ${f.hip}` : null, f.last_service_date ? `Last bred ${dateText(f.last_service_date)}` : null].filter(Boolean).join(" · ")}</p>
                <p className="text-[15px]"><SourceLink href={f.source_url} label="Sale result" /></p>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
