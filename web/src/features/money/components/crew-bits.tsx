import { Badge } from "@core/ui/badge";
import { dollars } from "../domain/dollars";

/** What one person was paid in one year, with the 1099 note for a contractor over the line. */
export function YearPaid({ year, cents, flag, formOnFile }: { year: number; cents: number; flag: boolean; formOnFile: boolean }) {
  return (
    <div className="grid gap-1">
      <p><span>Paid in</span> <span className="num">{year}</span>: <span className="num font-semibold">{dollars(cents)}</span></p>
      {flag && (
        <p className="flex flex-wrap items-center gap-2"><Badge tone="warn">may need a 1099-NEC</Badge><span>{formOnFile ? "W-9 on file: yes" : "W-9 on file: no"}</span></p>
      )}
    </div>
  );
}
