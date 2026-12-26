import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getHorseAccess } from "@/lib/data/horses";
import { HistoryList, loadHistory } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { EmptyState, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Change history" };

export default async function HorseHistory({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string }> }) {
  const [{ id }, { name }] = await Promise.all([params, searchParams]);
  const ref = decodeURIComponent(id);
  const back = <BackLink href={`/horses/${encodeURIComponent(ref)}${name ? `?name=${encodeURIComponent(name)}` : ""}`}>Back to the horse</BackLink>;
  const access = await getHorseAccess(ref);
  if (!access.animalId) notFound();
  if (!access.canEdit) return <div className="grid gap-4">{back}<EmptyState icon="lock" title="Only owners and editors see the history" body="Ask an owner to give you Can edit on the horse's People tab." /></div>;
  const lines = await loadHistory(access.animalId);
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-5">
      {back}
      <PageHeader title="Change history" sub="Every change to this horse's details, newest first." />
      {lines.state === "error" ? <p role="alert" className="error-box">The history didn&rsquo;t load. Reload the page to try again.</p> : <HistoryList lines={lines.rows} />}
    </div>
  );
}
