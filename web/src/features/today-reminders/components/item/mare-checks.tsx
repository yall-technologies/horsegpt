import Link from "next/link";
import { addCheckAction } from "@/app/(app)/breeding/actions";
import { QuickCheck } from "@/components/breeding/action-form";
import { STATUS_WORDS } from "@/lib/data/breeding";
import { mareChecks } from "../../data/mare-checks";
import type { Named } from "../../data/item-types";

/** After checking a group: each mare's answer, saved on her own breeding record. */
export async function MareChecks({ horses }: { horses: Named[] }) {
  const rows = await mareChecks(horses);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="h-mare-checks" className="grid gap-2 print:hidden">
      <h2 id="h-mare-checks">How did each mare check?</h2>
      <p className="hint">One tap saves the result on her breeding record and plans what&apos;s next.</p>
      <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
        {rows.map((m) => (
          <li key={m.breedingId} className="grid gap-2 border-b border-line px-4 py-3 last:border-b-0">
            <p className="flex flex-wrap items-center justify-between gap-x-3">
              <Link href={`/breeding/${m.breedingId}`} className="inline-flex min-h-12 items-center font-semibold long-text">{m.name}</Link>
              <span className="text-muted">{STATUS_WORDS[m.status]}</span>
            </p>
            <QuickCheck action={addCheckAction} breedingId={m.breedingId} open />
          </li>
        ))}
      </ul>
    </section>
  );
}
