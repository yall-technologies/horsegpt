import Link from "next/link";
import { searchBusinesses } from "@/lib/directory";
import { stateName } from "@/lib/travel/states";

const SHOWN = 8;

/** Arenas and showgrounds from the business directory: real listings, shown once a state is picked. */
export async function StopArenas({ state }: { state: string }) {
  const found = await searchBusinesses({ state, type: "venue", page: 0 }).catch((e: unknown) => { console.error("[travel] StopArenas:", e instanceof Error ? e.message : e); return null; });
  const rows = found?.rows.slice(0, SHOWN) ?? [];
  if (!rows.length) return null;
  return (
    <section aria-labelledby="ar-h" className="grid gap-2">
      <h2 id="ar-h" className="text-[20px]">Arenas and showgrounds in {stateName(state)}</h2>
      <p className="text-[15px] text-muted">From the business directory.</p>
      <ul className="grid gap-2 md:grid-cols-2">
        {rows.map((a) => (
          <li key={a.slug}><Link href={`/businesses/${a.slug}`} className="flex min-h-14 flex-col justify-center rounded-[14px] border border-line bg-card px-4 py-2 text-ink no-underline hover:bg-side hover:text-ink">
            <span className="font-semibold long-text">{a.name}</span><span className="text-[14.5px] text-muted">{a.city ?? ""}</span></Link></li>
        ))}
      </ul>
      <p><Link href={`/businesses?type=venue&state=${state}`} className="inline-flex min-h-11 items-center font-semibold">See all arenas in {stateName(state)}</Link></p>
    </section>
  );
}
