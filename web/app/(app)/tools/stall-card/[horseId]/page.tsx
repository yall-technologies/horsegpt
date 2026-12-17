import type { Metadata } from "next";
import { BackLink } from "@/components/tools/back-link";
import { StallCard } from "@/components/tools/stall-card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { callName, getHorse } from "@/lib/data/care";
import { listContacts, stallExtras } from "@/lib/data/tools";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Stall card" };

export default async function StallCardPage({ params }: { params: Promise<{ horseId: string }> }) {
  const { horseId } = await params;
  const horse = await getHorse(horseId);
  if (!horse) return <EmptyState className="mt-4" icon="horse" title="That horse isn't on your list" body="Stall cards can be made for horses you own." action={{ label: "Pick a horse", href: "/tools/stall-card" }} />;
  const today = todayIn(await getTz());
  const [contacts, extras] = await Promise.all([listContacts(), stallExtras(horse.id, today)]);
  const name = callName(horse);
  return (
    <>
      <BackLink href="/tools/stall-card" label="Stall cards" />
      <PageHeader title={`Stall card: ${name}`} sub="Pick what goes on it, then print it or save the QR code. Feeding and medications come from the horse's health and schedule." />
      {(contacts.failed || extras.failed) && <div className="mb-4"><ErrorState title="Some details didn't load." body="The card may be missing contacts, the vet, feeding or medications. Reload the page to try again before you print." /></div>}
      <StallCard horseId={horse.id}
        base={{ callName: name, registeredName: horse.name, breed: horse.breed, color: horse.color, sex: horse.sex, foalYear: horse.foalYear, feeding: extras.feeding, medications: extras.medications }}
        contacts={contacts.rows.map((c) => ({ id: c.id, name: c.name, relation: c.relation, phone: c.phone }))}
        vets={extras.vets.map((v) => ({ id: v.id, name: v.name, business: v.business, phone: v.phone, afterHours: v.afterHours }))} />
    </>
  );
}
