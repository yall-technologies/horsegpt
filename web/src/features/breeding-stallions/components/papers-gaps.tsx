import Link from "next/link";
import { Section } from "@/components/breeding/bits";
import type { Gap } from "../domain/contract-words";

export function RegistrationGaps({ gaps, foalId }: { gaps: Gap[]; foalId: string | null }) {
  return (
    <Section id="gaps-h" title="Still missing for registration">
      {!gaps.length ? <p>Nothing is missing. Print this page and send it with your registry&apos;s form.</p> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {gaps.map((g) => (
            <li key={g.what} className="flex flex-wrap items-center justify-between gap-x-4 px-4 py-2">
              <span className="font-semibold">{g.what}</span>
              <Link href={g.href} className="inline-flex min-h-12 items-center">{g.link}</Link>
            </li>
          ))}
        </ul>
      )}
      {foalId && <p><Link href={`/horses/a-${foalId}`} className="inline-flex min-h-12 items-center font-semibold">Open the foal&apos;s page</Link></p>}
    </Section>
  );
}
