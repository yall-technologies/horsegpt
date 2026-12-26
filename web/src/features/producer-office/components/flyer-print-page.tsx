import type { Metadata } from "next";
import { officeForPrint } from "../data/print-read";
import { flyerFacts } from "../data/flyer-read";
import { FlyerMissing } from "./flyer-card";
import { FlyerSheet } from "./flyer-sheet";
import { PrintShell } from "./print-shell";

export const printFlyerMetadata: Metadata = { title: "Flyer" };

export async function PrintFlyerPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { event, tz } = await officeForPrint((await params).eventId);
  const flyer = await flyerFacts(event);
  return (
    <PrintShell back={`/producer/events/${event.id}`} options={<p className="text-[14px]">To save a PDF, tap Print, then pick Save as PDF.</p>}>
      {flyer.failed ? <p role="alert">Some details couldn&apos;t be read. Try again in a minute before you print.</p> : (
        <>
          <FlyerMissing items={flyer.missing} />
          <FlyerSheet event={event} flyer={flyer} tz={tz} />
        </>
      )}
    </PrintShell>
  );
}
