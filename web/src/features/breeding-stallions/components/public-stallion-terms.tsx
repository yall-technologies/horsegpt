import Link from "next/link";
import { programSlug } from "@/lib/incentives";
import { shippingWords } from "../domain/stallion-words";
import type { StallionAbout } from "../services/load-stallion-page";

/** What mares need, when semen ships and the programs he lists himself. */
export function PublicStallionTerms({ details, failed, programs, cutoffHour }: { details: StallionAbout | null; failed: boolean; programs: string[]; cutoffHour: number }) {
  const ships = details ? shippingWords(details.collection_days ?? [], cutoffHour) : null;
  const none = "Not listed yet. Ask with your request or send a message.";
  return (
    <section aria-labelledby="terms-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h2 id="terms-h" className="text-[19px]">Before you book</h2>
      <div className="grid gap-1">
        <h3 className="text-[16px]">What mares need</h3>
        <p className="whitespace-pre-line long-text">{failed ? "This can't be read right now. Try again in a minute." : details?.mare_needs ?? none}</p>
      </div>
      <div className="grid gap-1">
        <h3 className="text-[16px]">Shipping</h3>
        {failed ? <p>This can&apos;t be read right now. Try again in a minute.</p>
          : !ships && !details?.shipping_note ? <p>{none}</p>
          : <>{ships && <p>{ships}</p>}{details?.shipping_note && <p className="whitespace-pre-line long-text">{details.shipping_note}</p>}</>}
      </div>
      <div className="grid gap-1">
        <h3 className="text-[16px]">Incentive programs he lists</h3>
        {!programs.length ? <p>None listed by his owner.</p> : (
          <ul className="flex flex-wrap gap-x-5">{programs.map((p) => <li key={p}><Link href={`/incentives/${programSlug(p)}`} className="inline-flex min-h-12 items-center font-semibold underline long-text">{p}</Link></li>)}</ul>
        )}
      </div>
    </section>
  );
}
