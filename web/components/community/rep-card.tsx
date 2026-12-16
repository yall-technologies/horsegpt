import Link from "next/link";
import { OPEN_CLAIMS_MAX, RIGHTS, toVoting, type Reputation } from "@/lib/community-core";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

// The member's standing: rights level, accepted work and what's next. Built on accepted work, not clicks.
export function RepCard({ rep, notBuilt }: { rep: Reputation; notBuilt?: boolean }) {
  const next = toVoting(rep);
  return (
    <section aria-labelledby="rep-h"><Card className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="rep-h" className="mr-auto">Your trust</h2>
        <Badge tone={rep.rights === "new" ? "neutral" : "ok"}>{RIGHTS[rep.rights].name}</Badge>
      </div>
      <p className="text-[15.5px]">{RIGHTS[rep.rights].can}</p>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-[12px] bg-side px-2 py-2.5"><dt className="text-[13.5px] text-muted">Accepted</dt><dd className="text-[22px] font-bold num">{rep.accepted}</dd></div>
        <div className="rounded-[12px] bg-side px-2 py-2.5"><dt className="text-[13.5px] text-muted">Not accepted</dt><dd className="text-[22px] font-bold num">{rep.rejected}</dd></div>
        <div className="rounded-[12px] bg-side px-2 py-2.5"><dt className="text-[13.5px] text-muted">Open claims</dt><dd className="text-[22px] font-bold num">{rep.openClaims}<span className="text-[15px] font-semibold text-muted"> of {OPEN_CLAIMS_MAX}</span></dd></div>
      </dl>
      {rep.agreement != null && <p className="text-[15px]">Your audit votes agree with the final decision {Math.round(rep.agreement * 100)}% of the time.</p>}
      {next && (
        <p className="text-[15px]">
          To vote in audits: {next.items > 0 ? `${next.items} more accepted ${next.items === 1 ? "addition or fix" : "additions or fixes"}` : "accepted work done"}
          {next.days > 0 ? `, and ${next.days} more ${next.days === 1 ? "day" : "days"} as a member` : ""}.
        </p>
      )}
      {rep.suspendedUntil && <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15px]">New claims are paused until {rep.suspendedUntil} after several were found to have no basis.</p>}
      {notBuilt && <p className="text-[14.5px] text-muted">Trust numbers start counting once community records are switched on.</p>}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[15px]">
        {!next && <Link href="/audit">Audit queue</Link>}
        <Link href="/producer">Producer dashboard</Link>
        <Link href="/trust">What the labels mean</Link>
      </p>
    </Card></section>
  );
}
