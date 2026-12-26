import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "../back-link";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";

export const stallCardsMetadata: Metadata = { title: "Stall card" };

export async function StallCardsPage() {
  const horses = await listHorses();
  return (
    <>
      <BackLink />
      <PageHeader title="Stall card" action={horses.rows.length ? <ButtonLink href="/tools/stall-card/print" icon="file">Print many cards</ButtonLink> : undefined}
        sub={<>A printable card for the stall door: who to call, the vet, feeding, medications and notes, with a QR code. Contacts come from your <Link href="/tools/emergency">emergency contacts</Link>.</>} />
      {horses.failed && !horses.rows.length ? <ErrorState title="Your horses didn't load." body="Reload the page to try again." />
        : !horses.rows.length ? <EmptyState icon="horse" title="No horses yet" body="Add a horse first, then make its stall card here." action={{ label: "Add a horse", href: "/horses" }} />
        : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {horses.rows.map((h) => (
              <li key={h.id}>
                <Link href={`/tools/stall-card/${h.id}`} className="flex h-full min-h-11 items-center gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                  <Icon name="horse" size={22} className="text-teal" />
                  <span className="grid"><span className="font-bold">{callName(h)}</span><span className="text-[15px] text-muted">Make the stall card</span></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
