import { ErrorState } from "@core/ui/error-state";
import { usd } from "@/lib/incentives";
import { placeLabel } from "@/lib/data/results-read";
import { Section } from "@/components/breeding/bits";
import { loadCrossRecord } from "@features/breeding-stallions/server";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export async function CrossRecordSection({ stallion, mare, mareSire }: { stallion: string; mare: string; mareSire: string | null }) {
  const r = await loadCrossRecord(stallion, mareSire);
  return (
    <Section id="cross-h" title="How this cross has done" sub={mareSire ? <>Foals by {stallion} out of daughters of {mareSire}.</> : undefined}>
      {r.state === "no-sire" ? <p>{mare}&apos;s sire isn&apos;t on file, so foals of this cross can&apos;t be found. Add the sire on the horse&apos;s page.</p>
        : r.state === "error" ? <ErrorState title="This cross's record can't be read right now" body={r.why} />
        : (
          <div className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
            {r.record.tooFew && <p className="font-semibold">Too few foals to judge</p>}
            {!r.record.list.length ? <p>No foals of this cross with published results in what we hold.</p> : (
              <>
                {!r.record.tooFew && (
                  <p className="text-[17px] font-semibold num">{count(r.record.cross.foals, "foal", "foals")} with results, {r.record.cross.earners} earned money, {usd(r.record.cross.earned)} in all{r.record.cross.bestPlace ? `, best place ${placeLabel(String(r.record.cross.bestPlace))}` : ""}.</p>
                )}
                <ul className="divide-y divide-line">
                  {r.record.list.map((f) => (
                    <li key={f.name} className="grid gap-0.5 py-2">
                      <span className="font-semibold long-text">{f.name}</span>
                      <span className="text-[15px] text-muted long-text">Out of {f.dam}. {f.money ? `${usd(f.money)} counted` : "No money recorded"}{f.bestPlace ? `, best place ${placeLabel(String(f.bestPlace))}` : ""}.</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {r.record.others.foals > 0 && (
              <p className="num">His foals from other mares: {count(r.record.others.foals, "foal", "foals")}, {r.record.others.earners} earned money, {usd(r.record.others.earned)} in all{r.record.others.bestPlace ? `, best place ${placeLabel(String(r.record.others.bestPlace))}` : ""}.</p>
            )}
            <p className="text-[15px] text-muted">Counted from published results we hold, not every foal. We looked up {r.checked} of {count(r.damsTotal, "dam", "dams")} named in his {count(r.foalsTotal, "foal", "foals")} with results, highest earners first, and could tell the sire of {r.identified}.{r.capped ? " Only his highest earning results are listed by the source." : ""}</p>
          </div>
        )}
    </Section>
  );
}
