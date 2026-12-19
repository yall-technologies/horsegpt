import { cancelChange } from "@features/social-feed";
import { pct, shortDate } from "@features/social-feed";
import type { ChangeLine } from "@features/social-feed/server";
import { Badge, Card } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { PartyMark } from "@features/social-feed";
import { SectionLabel } from "@features/social-feed";

// A sale or share change that is waiting for people to sign (R6, R10, R32). Nothing changes before everyone says yes.
export function ChangeStatus({ lines, what, back, canCancel }: { lines: ChangeLine[]; what: string; back: string; canCancel: boolean }) {
  const first = lines[0];
  if (!first) return null;
  const sale = first.kind === "sale";
  const buyer = lines.find((l) => l.side === "buyer");
  const signers = lines.filter((l) => l.must_sign);
  const waiting = signers.filter((l) => l.decision !== "yes").length;
  return (
    <div className="grid gap-4">
      <Card className="grid gap-2">
        <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5">
          {buyer && <><dt className="text-muted">{sale ? "Buyer" : "New owner"}</dt><dd className="font-semibold long-text">{buyer.name} {buyer.party_kind === "business" && <Badge>Business</Badge>}</dd></>}
          <dt className="text-muted">{sale ? "What's sold" : "Change"}</dt>
          <dd className="font-semibold">{sale ? (first.sold_pct == null || first.sold_pct >= 100 ? `All of ${what} (100%)` : `${pct(first.sold_pct)} of ${what}`) : "Owner shares"}</dd>
          <dt className="text-muted">{sale ? `Date the buyer took ${what}` : "Date of sale"}</dt>
          <dd className="font-semibold tabular-nums">{shortDate(first.date_of_sale) || "Not set"}</dd>
        </dl>
      </Card>
      <section aria-labelledby="sign-h" className="grid gap-2">
        <SectionLabel id="sign-h">Who has to say yes ({signers.length - waiting} of {signers.length} done)</SectionLabel>
        <Card>
          <ul className="grid">
            {signers.map((l) => (
              <li key={`${l.side}-${l.name}`} className="flex min-h-14 items-center gap-3 border-b border-line py-2 last:border-b-0">
                <PartyMark name={l.name} kind={l.party_kind} />
                <span className="grid min-w-0 flex-1">
                  <span className="font-semibold long-text">{l.name}</span>
                  <span className="text-[14px] text-muted tabular-nums">
                    {l.side === "buyer" ? "Buyer accepts" : l.side === "seller" ? `Seller${l.share_before != null ? ` · ${pct(l.share_before)}` : ""}` : `Owner · ${pct(l.share_before)} → ${pct(l.share_after)}`}
                  </span>
                </span>
                <Badge tone={l.decision === "yes" ? "teal" : l.decision === "no" ? "danger" : "warn"}>
                  {l.decision === "yes" ? (l.side === "buyer" ? "Accepted" : "Signed") : l.decision === "no" ? "Said no" : "Waiting"}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      </section>
      {canCancel && (
        <form action={cancelChange}>
          <input type="hidden" name="change" value={first.change_id} /><input type="hidden" name="back" value={back} />
          <ConfirmButton className="btn btn-secondary min-h-14 md:min-h-12" label={sale ? "Cancel the sale" : "Cancel the change"} confirmLabel="Tap again to cancel. Nothing changes." />
        </form>
      )}
    </div>
  );
}
