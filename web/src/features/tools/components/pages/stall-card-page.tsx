import type { Metadata } from "next";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { callName, getHorse } from "@/lib/data/care";
import { listContacts } from "../../data/contacts";
import { stallCardChoices } from "../../data/stall-cards";
import { stallExtras } from "../../data/stall-extras";
import { BackLink } from "../back-link";
import { StallCard } from "../stall-card";
import { cardSourceFor } from "./card-source";

export const stallCardMetadata: Metadata = { title: "Stall card" };

export async function StallCardPage({ params }: { params: Promise<{ horseId: string }> }) {
  const { horseId } = await params;
  const horse = await getHorse(horseId);
  if (!horse) return <EmptyState className="mt-4" icon="horse" title="That horse isn't on your list" body="Stall cards can be made for horses on your list." action={{ label: "Pick a horse", href: "/tools/stall-card" }} />;
  const today = todayIn(await getTz());
  const [contacts, extras, choices] = await Promise.all([listContacts(), stallExtras(horse.id, today), stallCardChoices([horse.id])]);
  const failed = contacts.failed || extras.failed || choices.failed;
  const { path, source } = cardSourceFor(horse, contacts.rows, extras);
  return (
    <>
      <BackLink href="/tools/stall-card" label="Stall cards" />
      <PageHeader title={`Stall card: ${callName(horse)}`} sub="Pick what goes on it, save it, then print it. Feeding and medications come from the horse's health and schedule." />
      {failed && <div className="mb-4"><ErrorState title="Some details didn't load." body="Saving and printing are off so no card is changed or comes out with things missing. Reload the page to try again." /></div>}
      {!failed && extras.cut && <div className="mb-4"><ErrorState title="Not everything on record fits." body="Saving and printing are off because a medicine, feeding or a vet may be missing here. End or remove what the horse no longer gets in its health and schedule, then come back." /></div>}
      <StallCard key={horse.id} horseId={horse.id} path={path} source={source} saved={choices.cards[horse.id] ?? null} ready={!failed && !extras.cut} />
    </>
  );
}
