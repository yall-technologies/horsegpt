import type { RecordLine } from "../domain/lines";
import { FormStrip } from "./form-strip";
import { MoneySplit } from "./money-split";
import { RateFigures } from "./rate-figures";

/** Everything the results of one horse or rider say beyond the totals. */
export function RecordDepth({ lines, year, formRuns }: { lines: RecordLine[]; year: string | null; formRuns: number | null }) {
  return (
    <>
      {formRuns != null && <FormStrip lines={lines} most={formRuns} />}
      <RateFigures lines={lines} />
      <MoneySplit lines={lines} year={year} />
    </>
  );
}
