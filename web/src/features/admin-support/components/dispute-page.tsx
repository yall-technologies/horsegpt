import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/riding/print-button";
import { PageHeader } from "@core/ui";
import { missingEvidence, packJson } from "@features/plans-billing";
import { getDisputePack } from "@features/plans-billing/server";
import { isUuid } from "@core/graph/canonical-slugs";
import { requireAdmin } from "../server/admin";
import { DisputeFacts } from "./dispute-facts";
import { when } from "./bits";

export const disputeMetadata: Metadata = { title: "Dispute evidence" };

// On paper only the sheet shows, and the scrolling boxes around it open up so every page prints.
const PRINT = `@media print { @page { margin: 14mm } body *:not(:has(.print-sheet), .print-sheet, .print-sheet *), .no-print { display: none !important } *:has(.print-sheet) { display: block !important; height: auto !important; max-height: none !important; overflow: visible !important } dl { break-inside: avoid } }`;

/** One disputed charge: what our records show, to print, save as a PDF or download. Nothing is sent to Stripe from here. */
export async function DisputePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const pack = await getDisputePack(id);
  if (!pack) notFound();
  const missing = missingEvidence(pack);
  return (
    <div className="print-sheet grid gap-5">
      <style>{PRINT}</style>
      <div className="no-print">
        <p className="mb-2"><Link href="/admin/plans#disputes" className="inline-flex min-h-11 items-center">Back to plans</Link></p>
        <PageHeader title="Dispute evidence" sub="What our records show about this charge. Nothing is sent to Stripe from here: download it, then add it to the dispute in Stripe." />
        <div className="mt-3 flex flex-wrap gap-2">
          <PrintButton />
          <a className="btn" download={`dispute-${pack.dispute.reference}.json`} href={`data:application/json;charset=utf-8,${encodeURIComponent(packJson(pack))}`}>Download as a file</a>
        </div>
      </div>
      <h1 className="hidden print:block">Dispute evidence, {pack.dispute.reference}</h1>
      {missing.length > 0 && (
        <section className="no-print rounded-[16px] border border-line bg-side p-4">
          <h2 className="text-[17px]">Check before you answer</h2>
          <ul className="mt-1 list-disc pl-5">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
        </section>
      )}
      <DisputeFacts pack={pack} />
      <p className="text-[14px] text-muted">Made {when(pack.made_at)}. Times are Central.</p>
    </div>
  );
}
