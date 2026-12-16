import type { Metadata } from "next";
import Link from "next/link";
import { TRUST, PENDING_DAYS, APPEAL_DAYS, type RecordStatus, type TrustLevel } from "@/lib/community-core";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { RecordStatusTag, TrustChip } from "@/components/records/trust-chip";

export const metadata: Metadata = { title: "How records are labeled" };

const STATUSES: { s: RecordStatus; what: string; extra?: { officialOn?: string; was?: string; now?: string } }[] = [
  { s: "pending", what: `Just added. Counts in the horse's totals, not in leaderboards. Becomes official after ${PENDING_DAYS} days with no open claim, or right away when it's T1 or T2.`, extra: { officialOn: "2027-01-02" } },
  { s: "official", what: "Stands. Counts everywhere." },
  { s: "disputed", what: "Someone sent a claim with proof. It stays on the page while reviewers check it." },
  { s: "corrected", what: "Changed after review. The old value, the reason, the proof and the date stay on the record. Nothing is deleted.", extra: { was: "3rd", now: "2nd" } },
  { s: "upheld", what: "Reviewed and left as it was, with the reason." },
  { s: "final", what: `Decided, and the one appeal (within ${APPEAL_DAYS} days) is used or past. Only new association proof can reopen it.` },
];

// What the T1 to T5 chips and the status tags on every result mean. Linked from the chips' pages.
export default function TrustPage() {
  return (
    <div className="mx-auto grid max-w-[860px] gap-6">
      <PageHeader title="How records are labeled" sub="Every result, sire and dam shows where it came from and how sure we are. Records are free to look up, for everyone." />
      <section aria-labelledby="levels-h" className="grid gap-3">
        <h2 id="levels-h">Trust levels</h2>
        <ul className="grid gap-2">
          {([1, 2, 3, 4, 5] as TrustLevel[]).map((l) => (
            <li key={l}>
              <Card className="grid gap-2 md:grid-cols-[260px_1fr] md:items-center">
                <div><TrustChip level={l} /></div>
                <div>
                  <p>{TRUST[l].what}</p>
                  {!TRUST[l].counts && <p className="mt-1 text-[15px] font-semibold">Not counted in leaderboards or sire numbers.</p>}
                </div>
              </Card>
            </li>
          ))}
        </ul>
        <p className="text-[15.5px]">A higher level always wins over votes. A sire&apos;s numbers only count offspring whose sire is T4 or better, so a made-up horse can&apos;t pad a stallion&apos;s record.</p>
      </section>
      <section aria-labelledby="status-h" className="grid gap-3">
        <h2 id="status-h">Where a record is in review</h2>
        <ul className="grid gap-2">
          {STATUSES.map(({ s, what, extra }) => (
            <li key={s}>
              <Card className="grid gap-2 md:grid-cols-[260px_1fr] md:items-center">
                <div><RecordStatusTag status={s} {...extra} /></div>
                <p>{what}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>
      <Card tone="cream" className="grid gap-2">
        <h2>Something wrong?</h2>
        <p>Press <strong>This is wrong</strong> on the result, pick the one thing that&apos;s wrong, say what it should be and add proof. You can follow it in <Link href="/claims">My claims</Link>.</p>
        <p>Missing results? <Link href="/add-results">Add them</Link> from a photo, PDF or spreadsheet.</p>
      </Card>
    </div>
  );
}
