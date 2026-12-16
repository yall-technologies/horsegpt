import type { Metadata } from "next";
import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { listBarnInvoices } from "@/lib/data/invoices";
import { getMe } from "@/lib/supabase/server";
import { isVetPro, lastVisits, listPatients, myPractice, todaysVisits } from "@/lib/data/vet";
import { money, shownStatus, STATUS_WORDS } from "@/lib/invoices";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Vet practice" };

// A vet's home: the horses owners shared with me, what I logged today, and the bills I sent.
export default async function VetHome() {
  const me = await getMe();
  if (!me?.isAdmin && !(await isVetPro())) {
    return (
      <>
        <PageHeader title="Vet practice" sub="A page for vets, farriers and other pros that horse owners share horses with." />
        <EmptyState icon="shield" title="This page is for vets" body={<>It shows the horses owners shared with a vet, with visit logs and billing. If you are a vet, ask an owner to share a horse with your email as their vet and it will open here. Looking after your own horses? See <Link href="/care">Health and schedule</Link>. Not a vet? Send yours a link, or ask them for your records.</>}
          action={{ label: "Ask my vet", href: "/vet/ask" }} />
      </>
    );
  }
  const tz = await getTz();
  const today = todayIn(tz);
  const [pat, todayV, last, prac] = await Promise.all([listPatients(), todaysVisits(today), lastVisits(), myPractice()]);
  const bills = prac.practice ? await listBarnInvoices(prac.practice.id) : null;
  const name = new Map(pat.rows.map((p) => [p.animalId, p.name]));
  const open = (bills?.rows ?? []).filter((i) => i.status === "sent" || i.status === "overdue");
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Vet practice" sub="Horses their owners shared with you: log exams and treatments, see each horse's visit history, and bill the owner." />
      <p className="-mt-2 mb-4"><Link href="/vet/ask" className="inline-flex min-h-11 items-center font-semibold">Own horses? Ask my vet to add or send records</Link></p>
      {pat.state === "missing" ? <NotSwitchedOn what="Sharing a horse with a vet" /> : pat.state === "error" ? (
        <ErrorState title="Your patients didn't load." body="It may be a weak signal. Reload the page to try again." />
      ) : pat.rows.length === 0 ? (
        <EmptyState icon="horse" title="No horses shared with you yet"
          body={<>When an owner shares a horse with you as their vet, it shows up here. Ask them to open their horse&apos;s page, share it with your email as a vet, and let you edit records. Horses you own are on <Link href="/care">Health and schedule</Link>.</>} />
      ) : (
        <div className="grid gap-8">
          <section aria-labelledby="v-today">
            <h2 id="v-today" className="mb-2">Today&apos;s visits</h2>
            {todayV.rows.length === 0 ? <p className="text-muted">Nothing logged today. Open a patient below to log an exam or treatment.</p> : (
              <ul className="grid gap-2">
                {todayV.rows.map((v) => (
                  <li key={v.id}><Link href={`/vet/${v.animalId}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                    <span className="long-text min-w-0 flex-1 font-semibold">{name.get(v.animalId) ?? "A horse"}: {v.title || "Vet visit"}</span><span className="text-[14.5px] text-muted">{longDate(v.date)}</span></Link></li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="v-pat">
            <h2 id="v-pat" className="mb-2">My patients</h2>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {pat.rows.map((p) => (
                <li key={p.animalId}>
                  <Link href={`/vet/${p.animalId}`} className="flex h-full flex-col gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                    <span className="long-text text-[18px] font-bold">{p.name}</span>
                    <span className="text-[15px] text-muted">{last.has(p.animalId) ? `Last visit by you: ${longDate(last.get(p.animalId)!)}` : "No visits by you yet"}</span>
                    <span className="mt-1 flex flex-wrap gap-2">
                      {p.canEdit && p.canSeeHealth ? <Badge tone="ok">You can log visits</Badge> : <Badge tone="warn">Read only</Badge>}
                      {p.linked && <Badge tone="teal">Listed as their vet</Badge>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      <section aria-labelledby="v-bills" className="mt-8">
        <h2 id="v-bills" className="mb-2">Bills I sent</h2>
        {!prac.practice ? (
          <Card><p className="text-muted">To bill owners you need a practice page of your own (a business on your <Link href="/profiles">profiles page</Link>). Bills go out from it, and the owner joins it as a client.</p></Card>
        ) : open.length === 0 ? (
          <p className="text-muted">No unpaid bills from {prac.practice.name}. <Link href="/barn/billing">See all bills</Link></p>
        ) : (
          <>
            <ul className="grid gap-2">
              {open.slice(0, 6).map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3">
                  <span className="num min-w-0 flex-1 font-semibold">{i.number ?? "Bill"}</span><Badge tone={shownStatus(i.status, i.dueOn, today) === "overdue" ? "danger" : "neutral"}>{STATUS_WORDS[shownStatus(i.status, i.dueOn, today)]}</Badge>
                  <span className="num text-[18px] font-semibold">{money(i.totalCents)}</span>
                </li>
              ))}
            </ul>
            <ButtonLink href="/barn/billing" size="sm" className="mt-3">Manage my bills</ButtonLink>
          </>
        )}
      </section>
    </>
  );
}
