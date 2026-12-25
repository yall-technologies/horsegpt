import Link from "next/link";
import { Badge, Button, Card, EmptyState, ErrorState } from "@core/ui";
import { linkClaims } from "../server/link-claims";
import { decideLinkClaim } from "../services/decide-link-claim-action";

const TYPES: Record<string, string> = {
  person: "Person", organization: "Business", animal: "Horse", place_venue: "Place", event_show: "Event",
};

/** Page claims that came by another member's link or from setup. Neither is proof, so a person decides. */
export async function LinkClaims({ status }: { status: string }) {
  const rows = await linkClaims(status);
  return (
    <section className="mb-8 grid gap-3">
      <h2>Claims by link or from setup</h2>
      <p className="text-muted">These came by another member&apos;s link, or from the setup screen without a sure match. Check that the page belongs to the person asking before you approve.</p>
      {!rows ? <ErrorState title="These claims can't be read right now" body="Try again in a minute." />
        : !rows.length ? <EmptyState icon="check" title="Nothing here" body="No claims in this list." />
        : (
          <ul className="grid gap-3">
            {rows.map((r) => (
              <li key={r.id}>
                <Card className="grid gap-2">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{r.page_name}</span>
                    <span className="text-muted">{TYPES[r.page_type] ?? "Page"}</span>
                    {r.status !== "pending" && <Badge>{r.status}</Badge>}
                  </p>
                  <p>Claimed by <Link href={`/members/${r.member_no}`} className="underline">{r.claimant_name}</Link> · {r.invited_by_name ? `link from ${r.invited_by_name}` : "no sender: from setup, or the sender's account is closed"}</p>
                  {r.decision_note && <p className="text-[14.5px] text-muted">Decision: {r.decision_note}</p>}
                  {r.status === "pending" && (
                    <form action={decideLinkClaim} className="grid gap-2">
                      <input type="hidden" name="claim" value={r.id} />
                      <label className="grid gap-1"><span className="text-[14.5px] font-semibold">Note (sent to them)</span>
                        <input name="note" maxLength={500} className="input min-h-11" /></label>
                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" name="decision" value="approve" variant="primary" size="sm">Approve</Button>
                        <Button type="submit" name="decision" value="reject" variant="secondary" size="sm">Turn down</Button>
                      </div>
                    </form>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
