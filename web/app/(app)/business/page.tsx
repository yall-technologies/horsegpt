import type { Metadata } from "next";
import { EnquiryForm } from "@/components/business/forms";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { Icon, type IconName } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { longDate } from "@/lib/care-dates";
import { ORG_TYPES, SIZES, STATUSES, WANTS, myEnquiries } from "@/lib/data/business";
import { EntityShell } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { BusinessHomePage } from "@features/business-studio/server";

export const metadata: Metadata = { title: "HorseGPT for your business" };

const OFFERS: [IconName, string, string][] = [
  ["globe", "Your name and colors", "HorseGPT for your members, with your logo, colors and web address."],
  ["horse", "Member and horse records", "Members, horses, papers and health records in one place, each member sees their own."],
  ["ribbon", "Entries, draws and results", "Take entries, post draws and results, and keep standings for your shows."],
  ["search", "Registry and pedigree lookup", "Let members look up your registry's horses and pedigrees from the chat."],
  ["chat", "A helper that knows your rules", "Answers from your own rulebook and handbook, with the page it came from."],
  ["database", "Bring your old records", "We help move results, members and horses from spreadsheets or your old system."],
];

// For associations, show producers and breed registries: what we can set up, and an enquiry form.
export default async function Business() {
  const mine = await myEnquiries();
  const me = await getMe();
  return (
    <>
      <PageHeader title="HorseGPT for your business" sub="For associations, show and event producers, breed registries and clubs." />
      {me ? <EntityShell entityType="organization" entityUuid={me.userId} title={me.firstName} role="Producer" claimed /> : null}
      <BusinessHomePage />
      <p><a className="tap-link" href="/business/studio">Open Owner Studio</a></p>
      <section aria-labelledby="what-h" className="grid gap-3">
        <h2 id="what-h" className="text-[19px]">What we can set up</h2>
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {OFFERS.map(([icon, t, b]) => (
            <li key={t}><Card className="flex h-full gap-3">
              <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name={icon} /></span>
              <span><span className="block font-bold">{t}</span><span className="text-[15px] text-muted">{b}</span></span>
            </Card></li>
          ))}
        </ul>
        <p className="text-[15px] text-muted">Every setup keeps your members&rsquo; records private to them, works on phones, and keeps riders under 18 shown by initials only.</p>
      </section>
      <section aria-labelledby="ask-h" className="mt-8 grid gap-3">
        <h2 id="ask-h" className="text-[19px]">Tell us about your group</h2>
        <Card><EnquiryForm types={ORG_TYPES} wants={WANTS} sizes={SIZES} /></Card>
      </section>
      {mine.rows.length > 0 && (
        <section aria-labelledby="sent-h" className="mt-8 grid gap-2">
          <h2 id="sent-h" className="text-[19px]">Your enquiries</h2>
          <ul className="grid gap-2">
            {mine.rows.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-3 py-2 text-[15px]">
                <span className="min-w-0 flex-1 long-text"><span className="font-semibold">{e.org_name}</span> · sent {longDate(e.created_at.slice(0, 10))}</span>
                <Badge tone={e.status === "new" ? "teal" : "neutral"}>{STATUSES.find(([k]) => k === e.status)?.[1] ?? e.status}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
