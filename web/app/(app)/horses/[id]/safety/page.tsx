import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertForm, FoundButton, TagCode, TagForm } from "@features/my-horses";
import { AlertNotice, FinderNotes, loadAlert, loadFinderNotes, loadTag } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { todayIn } from "@/lib/care-dates";
import { getHorse, getHorseAccess } from "@/lib/data/horses";
import { listContacts, stallExtras } from "@features/tools/server";
import { siteUrl } from "@core/email/send";
import { getTz } from "@core/config/tz";
import { EmptyState, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Safety tag and alerts" };

export default async function SafetyPage({ params }: { params: Promise<{ id: string }> }) {
  const ref = decodeURIComponent((await params).id);
  const page = `/horses/${encodeURIComponent(ref)}`;
  const back = <BackLink href={page}>Back to the horse</BackLink>;
  const [access, { horse }] = await Promise.all([getHorseAccess(ref), getHorse(ref)]);
  if (!access.animalId || !horse) notFound();
  if (!access.canEdit) return <div className="grid gap-4">{back}<EmptyState icon="lock" title="Only owners and editors open this" body="Ask an owner to give you Can edit on the horse's People tab." /></div>;
  const today = todayIn(await getTz());
  const [{ tag, canManage, failed }, alert, notes, contacts, extras, site] = await Promise.all([
    loadTag(access.animalId), loadAlert(access.animalId), loadFinderNotes(access.animalId), listContacts(), stallExtras(access.animalId, today), siteUrl()]);
  const name = horse.callName || horse.name;
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-8">
      <div className="grid gap-5">{back}<PageHeader title="Safety tag and alerts" sub={`For ${name}.`} /></div>
      {(failed || contacts.failed || extras.failed || extras.cut || notes.state === "error") && <p role="alert" className="error-box">Part of this page didn&rsquo;t load. Reload it before you change anything.</p>}
      <section aria-labelledby="alert" className="grid gap-3">
        <h2 id="alert">Missing or stolen</h2>
        {alert && <AlertNotice alert={alert} name={name}><Link href={`/horses/a-${access.animalId}/poster`} className="inline-flex min-h-12 items-center font-semibold">Open the poster</Link></AlertNotice>}
        {alert && <FoundButton animalId={access.animalId} />}
        <details className="rounded-[14px] border border-line bg-side">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{alert ? "Change the alert" : `Post ${name} as missing or stolen`}</summary>
          <AlertForm key={alert ? "open" : "none"} animalId={access.animalId} alert={alert} today={today} />
        </details>
      </section>
      <section aria-labelledby="tag" className="grid gap-4">
        <h2 id="tag">QR tag</h2>
        <p>Print the code for the halter, trailer or stall. Anyone who scans it sees the horse, what you pick here, and a way to write to you. They don&rsquo;t need an account.</p>
        {tag?.is_on && <TagCode token={tag.token} name={name} site={site} />}
        {canManage
          ? <TagForm key={tag?.token ?? "new"} animalId={access.animalId} tag={tag} contacts={contacts.rows.map((c) => ({ id: c.id, label: `${c.name}${c.relation ? ` (${c.relation})` : ""}, ${c.phone}` }))}
              vets={extras.vets.map((v) => ({ id: v.id, label: [v.name, v.business, v.afterHours ?? v.phone].filter(Boolean).join(", ") }))} />
          : <p className="text-muted">Only an owner can change the tag.</p>}
        <p>Need a full card that reads with no signal? <Link href={`/tools/stall-card/${access.animalId}`}>Make a stall card</Link>.</p>
      </section>
      <section aria-labelledby="notes" className="grid gap-3"><h2 id="notes">Notes from people who scanned it</h2><FinderNotes notes={notes.rows} /></section>
    </div>
  );
}
