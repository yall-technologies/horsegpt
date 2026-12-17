import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { FIRST_AID, FIRST_AID_NOTE } from "@/lib/first-aid";

export const metadata: Metadata = { title: "First aid" };

export default function FirstAidPage() {
  return (
    <>
      <PageHeader title="First aid for horses" sub="What to do in the first minutes, and when to call the vet." />
      <p role="note" className="mb-5 flex items-start gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3"><Icon name="alert" className="mt-0.5 shrink-0" />{FIRST_AID_NOTE}</p>
      <div className="mb-5 flex flex-wrap gap-3">
        <Link href="/health/first-aid/card" className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line bg-card px-5 font-semibold hover:bg-soft">Emergency card (print)</Link>
        <Link href="/health/first-aid/kit" className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line bg-card px-5 font-semibold hover:bg-soft">First-aid kit checklist</Link>
      </div>
      <ul className="grid gap-4 md:grid-cols-2">
        {FIRST_AID.map((t) => (
          <li key={t.slug}>
            <Card className="h-full">
              <h2 className="mb-1 flex items-center gap-2 text-[19px]"><Icon name={t.icon} className="text-teal" />{t.title}</h2>
              <p className="mb-3 text-muted">{t.short}</p>
              <Link href={`/health/first-aid/${t.slug}`} className="font-semibold">Read: {t.title}</Link>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
