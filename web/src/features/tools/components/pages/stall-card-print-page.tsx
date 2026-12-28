import type { Metadata } from "next";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { listHorses } from "@/lib/data/care";
import { listContacts } from "../../data/contacts";
import { stallCardChoices } from "../../data/stall-cards";
import { stallExtrasFor } from "../../data/stall-extras";
import { BackLink } from "../back-link";
import { StallCardPrint } from "../stall-card-print";
import { cardSourceFor } from "./card-source";

export const stallCardPrintMetadata: Metadata = { title: "Print stall cards" };

export async function StallCardPrintPage() {
  const horses = await listHorses();
  const ids = horses.rows.map((h) => h.id);
  const today = todayIn(await getTz());
  const [contacts, extras, choices] = await Promise.all([listContacts(), stallExtrasFor(ids, today), stallCardChoices(ids)]);
  const failed = horses.failed || contacts.failed || choices.failed || Object.values(extras).some((e) => e.failed);
  const cut = Object.values(extras).some((e) => e.cut);
  return (
    <>
      <BackLink href="/tools/stall-card" label="Stall cards" />
      <div data-noprint><PageHeader title="Print stall cards" sub="One card a page, the way you saved each one. To change a card, open that horse's stall card." /></div>
      {horses.failed && !ids.length ? <ErrorState title="Your horses didn't load." body="Reload the page to try again." />
        : !ids.length ? <EmptyState icon="horse" title="No horses yet" body="Add a horse first, then make its stall card here." action={{ label: "Add a horse", href: "/horses" }} />
        : (
          <>
            {failed && <div className="mb-4" data-noprint><ErrorState title="Some details didn't load." body="Printing is off so no card comes out with things missing. Reload the page to try again." /></div>}
            {!failed && cut && <div className="mb-4" data-noprint><ErrorState title="Not everything on record fits." body="Printing is off because a medicine, feeding or a vet may be missing from a card. End or remove what a horse no longer gets in its health and schedule, then come back." /></div>}
            <StallCardPrint ready={!failed && !cut} horses={horses.rows.map((h) => ({ id: h.id, ...cardSourceFor(h, contacts.rows, extras[h.id]), saved: choices.cards[h.id] ?? null }))} />
          </>
        )}
    </>
  );
}
