import Link from "next/link";
import { packingLists } from "../data/packing-lists";
import { PackingForms } from "./packing-forms";

/** Under a trip's checklist: bring in one of the member's saved lists, or keep this one for next time. */
export async function PackingPick({ tripId }: { tripId: string }) {
  const lists = await packingLists();
  return (
    <details className="rounded-[16px] border border-line bg-card px-4 py-1">
      <summary className="min-h-12 cursor-pointer content-center font-semibold">Your saved packing lists</summary>
      <div className="grid gap-4 py-2">
        {lists.failed && <p role="alert" className="error-box">Your saved lists didn&rsquo;t load. Reload the page.</p>}
        <PackingForms tripId={tripId} lists={lists.rows.map((l) => ({ id: l.id, name: l.name }))} />
        <p><Link href="/travel/packing" className="inline-flex min-h-11 items-center font-semibold">Change your lists</Link></p>
      </div>
    </details>
  );
}
