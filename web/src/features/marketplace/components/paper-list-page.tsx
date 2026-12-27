import "server-only";
import Link from "next/link";
import { Badge, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { paperState, paperTitle } from "../domain/paper-words";
import { dealWhen } from "../services/deal-when";
import { readPapers } from "../services/paper-read";

/** Every paper the member is on. */
export async function PaperListPage() {
  const [found, when] = await Promise.all([readPapers(), dealWhen()]);
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <PageHeader title="Your papers" sub="Bills of sale and other papers you sign with another member." />
      {found.failed ? <ErrorState title="Your papers didn't load" body="Nothing was lost. Refresh to try again." />
        : !found.rows.length ? <EmptyState icon="pencil" title="No papers yet" body="A paper is made for you when you have a deal or a trial." action={{ label: "Go to the Marketplace", href: "/market" }} />
        : (
          <ul className="grid gap-2" aria-label="Your papers">
            {found.rows.map((p) => (
              <li key={p.id} className="relative grid gap-1 rounded-[14px] border border-line bg-card p-4">
                <Link href={`/deal-papers/${p.id}`} className="font-semibold text-ink long-text after:absolute after:inset-0 after:content-['']">{paperTitle(p)}</Link>
                <p className="flex flex-wrap items-center gap-2"><Badge tone={p.status === "signed" ? "ok" : "neutral"}>{paperState(p)}</Badge><span className="text-[14.5px] text-muted">{when(p.created_at)}</span></p>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
