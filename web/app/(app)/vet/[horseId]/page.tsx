import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TzCookie } from "@/components/care/tz-cookie";
import { VisitForm, BillForm } from "@/components/vet/visit-form";
import { InviteOwner } from "@/components/vet/invite-owner";
import { NotAPatient } from "@/components/vet/not-a-patient";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { billedRecords } from "@/lib/data/invoices";
import { getHorse } from "@/lib/data/care";
import { getPatient, isClientOf, listVisits, myPractice } from "@/lib/data/vet";
import { accessWords } from "@/lib/vet";
import { money } from "@/lib/invoices";
import { getTz } from "@core/config/tz";

export async function generateMetadata({ params }: { params: Promise<{ horseId: string }> }): Promise<Metadata> {
  const p = await getPatient((await params).horseId);
  return { title: p ? `${p.name}: vet visits` : "Vet visits" };
}

// One patient: log an exam or treatment, the visit history, and the bill to the owner.
export default async function PatientPage({ params }: { params: Promise<{ horseId: string }> }) {
  const { horseId } = await params;
  const p = await getPatient(horseId);
  if (!p) {
    const own = await getHorse(horseId); // an owner reads and adds vet records on the horse's own health page
    if (own) redirect(`/care/${own.id}?tab=vet`);
    return <NotAPatient />;
  }
  const tz = await getTz();
  const today = todayIn(tz);
  const [visits, prac] = await Promise.all([listVisits(p.animalId), myPractice()]);
  const billed = await billedRecords(visits.rows.map((v) => v.id));
  const mine = visits.rows.filter((v) => v.mine);
  const billable = mine.filter((v) => !billed.has(v.id)).map((v) => ({ id: v.id, title: v.title, dateWords: longDate(v.date) }));
  const client = prac.practice ? await isClientOf(prac.practice.id, p.ownerId) : false;
  const canLog = p.canEdit && p.canSeeHealth;
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title={p.name} sub={accessWords(p.canEdit, p.canSeeHealth)} action={<Link href="/vet" className="inline-flex min-h-12 items-center font-semibold">All patients</Link>} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-6">
          <Card>
            <h2 className="mb-3 text-[19px]">Log a visit</h2>
            {canLog ? <VisitForm horse={p.animalId} horseName={p.name} today={today} /> : <p className="text-muted">{accessWords(p.canEdit, p.canSeeHealth)} What you can do now is read the history.</p>}
          </Card>
          <Card>
            <h2 className="mb-1 text-[19px]">Bill the owner</h2>
            <p className="mb-3 text-[15px] text-muted">One line per visit, tied to the record. The owner gets it under Money, then Bills, and can pay by card.</p>
            {visits.state === "ok" && !prac.practice ? (
              <p className="text-muted">Bills go out from a practice page of your own. Make a business on your <Link href="/profiles">profiles page</Link>, then come back.</p>
            ) : !client ? (
              <div className="grid gap-3">
                <p>{p.name}&apos;s owner isn&apos;t a client of {prac.practice?.name ?? "your practice"} yet. Send them a one-time invite. Once they accept, you can bill them.</p>
                {prac.practice && <InviteOwner practice={prac.practice.id} />}
              </div>
            ) : (
              <BillForm horse={p.animalId} horseName={p.name} visits={billable} />
            )}
          </Card>
        </div>
        <section aria-labelledby="v-hist">
          <h2 id="v-hist" className="mb-2">Visit history</h2>
          {visits.state === "error" ? <ErrorState title="The history didn't load." body="It may be a weak signal. Reload the page to try again." /> : visits.rows.length === 0 ? (
            <p className="text-muted">No health visits on {p.name} yet.</p>
          ) : (
            <ul className="grid gap-2" aria-label={`${p.name} visits`}>
              {visits.rows.map((v) => {
                const b = billed.get(v.id);
                return (
                  <li key={v.id} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
                    <p className="flex flex-wrap items-baseline gap-x-3"><span className="long-text min-w-0 flex-1 font-semibold">{v.title || "Vet visit"}</span><span className="num text-[14.5px] text-muted">{longDate(v.date)}</span></p>
                    {(v.details.findings || v.details.product) && <p className="long-text text-[15px]">{[v.details.product && `${v.details.product}${v.details.dose ? `, ${v.details.dose}` : ""}`, v.details.findings].filter(Boolean).join(". ")}</p>}
                    <p className="flex flex-wrap items-center gap-2 text-[14.5px] text-muted">
                      {v.details.givenBy ? `By ${v.details.givenBy}` : v.mine ? "By you" : "Added by someone else"}
                      {b && <Badge tone={b.status === "paid" ? "ok" : "teal"}>{b.status === "paid" ? "Billed and paid" : "Billed"} {money(b.cents)}</Badge>}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
