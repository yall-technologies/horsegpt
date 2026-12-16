import type { Metadata } from "next";
import Link from "next/link";
import { AskVetForm } from "@/components/health/ask-vet-form";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";

export const metadata: Metadata = { title: "Ask my vet" };

// For owners who are not vets: give your vet access to chosen horses' health records, and/or ask them to send your records.
export default async function AskVetPage() {
  const h = await listHorses();
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <p><Link href="/vet" className="inline-flex min-h-11 items-center">Back to Vet practice</Link></p>
      <PageHeader title="Ask my vet" sub="Not a vet? Send your vet a link so they can add records to your horses, or ask them to send you the records they already have." />
      {h.failed && h.rows.length === 0 ? <ErrorState title="Your horses didn't load." body="It may be a weak signal. Reload the page to try again." />
        : h.rows.length === 0 ? <EmptyState icon="horse" title="Add a horse first" body="Your vet's link is made for each horse on your list." action={{ label: "Add a horse", href: "/horses" }} />
        : <AskVetForm horses={h.rows.map((x) => ({ id: x.id, name: callName(x) }))} />}
    </div>
  );
}
