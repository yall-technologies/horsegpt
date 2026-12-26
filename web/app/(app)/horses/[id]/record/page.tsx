import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecordSheet, loadRecord } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { PrintButton } from "@/components/riding/print-button";
import { PrintStyles } from "@/components/tools/print-styles";
import { getHorseAccess } from "@/lib/data/horses";
import { PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Full record" };

export default async function RecordPage({ params }: { params: Promise<{ id: string }> }) {
  const ref = decodeURIComponent((await params).id);
  const access = await getHorseAccess(ref);
  const record = access.animalId ? await loadRecord(ref, access.animalId) : null;
  if (!record) notFound();
  const page = `/horses/${encodeURIComponent(ref)}`;
  return (
    <div className="mx-auto grid w-full max-w-[820px] gap-6">
      <PrintStyles />
      <BackLink href={page}>Back to the horse</BackLink>
      <PageHeader title="Full record" sub={`Everything on ${record.horse.callName || record.horse.name} that you're allowed to see, in one place.`} />
      {record.failed ? <p role="alert" className="error-box">Part of the record didn&rsquo;t load. Reload the page before you print or download it.</p>
        : <div className="flex flex-wrap gap-2"><PrintButton /><a href={`${page}/record/download`} download className="btn btn-secondary">Download for a spreadsheet</a></div>}
      <RecordSheet record={record} />
    </div>
  );
}
