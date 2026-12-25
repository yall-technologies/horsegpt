import { Badge } from "@core/ui";
import { haulerWords } from "../domain/hauler-words";
import type { HaulerRecord } from "../server/hauler-records";

const RECORD = "https://safer.fmcsa.dot.gov/CompanySnapshot.aspx";

/** What the federal record says about the hauler behind a post, or that nobody has checked. */
export function HaulerBadge({ record }: { record?: HaulerRecord }) {
  if (!record?.proven) return <p className="text-[14.5px] text-muted">USDOT and insurance not checked. Ask for both.</p>;
  return (
    <div className="grid gap-1">
      <ul className="flex flex-wrap gap-1.5" aria-label="Federal hauling record">{haulerWords(record).map((l) => <li key={l.text}><Badge tone={l.tone}>{l.text}</Badge></li>)}</ul>
      <p className="text-[14.5px] text-muted long-text">{record.legalName}, USDOT {record.usdot}. Checked {new Date(record.checkedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} on the{" "}
        <a href={RECORD} target="_blank" rel="noreferrer" className="underline">federal record</a>.</p>
    </div>
  );
}
