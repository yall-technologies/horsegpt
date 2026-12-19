import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { getLines } from "@/lib/data/page-people";
import { animalIdOf, getPartnership } from "@/lib/data/rules";
import { findResults } from "@/lib/data/results-read";
import { SubPage } from "@/components/people/sub-page";
import { Badge, EmptyState, ErrorState, Icon } from "@core/ui";
import { horseCtx } from "../services/horse-ctx";
import { PartnershipForm } from "./partnership-form";

export const racingPartnershipMetadata: Metadata = { title: "Racing partnership" };

// Racing partnership view for a horse that races: partnership name, partners' percent shares, managing partner,
// how expenses are split, and a link to the horse's published race record.
export async function RacingPartnershipPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string }> }) {
  const sp = await searchParams;
  const c = await horseCtx(params, Promise.resolve(sp));
  const animalId = animalIdOf(c.ref);
  const sharesHref = `${c.base}/shares${c.q}`;
  const frame = (body: ReactNode) => (
    <SubPage back={sharesHref} backLabel="Back to owner shares" title={`Racing partnership: ${c.short}`}
      sub={`Who owns ${c.short}'s racing, by percent, and who manages it. Only ${c.short}'s owner and people they share money details with can see this.`}>
      {body}
    </SubPage>
  );

  if (!animalId) return frame(
    <EmptyState icon="horse" title="Add this horse to your horses first" body={`Racing partnerships are kept on horses a member added to HorseGPT. Add ${c.short} to your horses, then set up the partnership there.`}
      action={{ label: "Your horses", href: "/horses" }} />);

  const [p, lines, record] = await Promise.all([getPartnership(animalId), getLines(c.page), findResults(c.horse.name)]);
  if (p.state === "error") return frame(<ErrorState title="The partnership didn't load" body="Nothing is lost. Reload the page to try again." />);
  if (p.state === "missing") return frame(<EmptyState icon="profiles" title="Racing partnerships aren't switched on yet" body="Nothing is lost in the meantime." />);

  const hit = record.ok ? record.data.find((h) => h.kind === "horse" && h.name.toLowerCase() === c.horse.name.toLowerCase()) : undefined;
  const recordHref = hit ? `/results/horse/${hit.src}/${encodeURIComponent(hit.ref)}` : null;
  const seed = lines.state === "ok" ? lines.rows.filter((l) => l.role === "owner" && l.status === "active" && l.share_pct != null).map((l) => ({ name: l.name, share: l.share_pct ?? 0 })) : [];
  const part = p.partnership;

  return frame(
    <>
      <section aria-labelledby="rp-view-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4 md:p-5">
        <h2 id="rp-view-h" className="text-[19px] long-text">{part ? part.name : "No racing partnership yet"}</h2>
        {part ? (
          <>
            <table className="w-full text-left">
              <caption className="sr-only">Partners and their shares</caption>
              <thead><tr className="text-[14px] text-muted"><th scope="col" className="py-1.5 font-semibold">Partner</th><th scope="col" className="py-1.5 text-right font-semibold">Share</th></tr></thead>
              <tbody>
                {part.partners.map((pt) => (
                  <tr key={pt.seq} className="border-t border-line">
                    <td className="py-2.5 long-text">{pt.name} {pt.is_managing && <Badge tone="teal">Managing partner</Badge>}</td>
                    <td className="py-2.5 text-right font-semibold num">{pt.share_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="grid gap-1">
              <h3 className="text-[16px]">Expense split</h3>
              <p className="long-text">{part.expense_note ?? "No note yet."}</p>
            </div>
          </>
        ) : (
          <p className="text-muted">{p.canEdit ? `Set up who owns ${c.short}'s racing below.` : `${c.short}'s owner hasn't set up a racing partnership.`}</p>
        )}
        <p>
          {recordHref
            ? <Link href={recordHref} className="inline-flex min-h-11 items-center gap-1.5 font-semibold"><Icon name="ribbon" size={18} />See {c.short}&rsquo;s race record</Link>
            : <span className="text-muted">{record.ok ? `No published race record found for ${c.horse.name} yet.` : "Race records aren't answering right now."}</span>}
        </p>
      </section>

      {p.canEdit && (
        <section aria-labelledby="rp-edit-h" className="grid gap-2">
          <h2 id="rp-edit-h" className="text-[19px]">{part ? "Change the partnership" : "Set up the partnership"}</h2>
          <PartnershipForm horseRef={c.ref} initial={part} seed={seed} />
        </section>
      )}
    </>
  );
}
