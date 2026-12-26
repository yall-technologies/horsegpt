import type { Metadata } from "next";
import { GearPage } from "@features/barn-manager/server";
import { loadHome } from "../services/load-home";

export const homeMetadata: Metadata = { title: "Gear" };

/** Notes saved before the gear lists existed. They are still here to read. */
async function OlderNotes() {
  const { rows, error } = await loadHome();
  if (!error && rows.length === 0) return null;
  return (
    <section aria-labelledby="older-gear-notes" className="mt-6 grid gap-3 md:pb-14">
      <h2 id="older-gear-notes">Older gear notes</h2>
      {error ? <p className="text-muted">Your older gear notes didn&apos;t load. Reload the page to try again.</p> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {rows.map((row) => <li key={row.id} className="long-text px-4 py-3">{row.label}</li>)}
        </ul>
      )}
    </section>
  );
}

export function HomePage({ searchParams }: Pick<Parameters<typeof GearPage>[0], "searchParams">) {
  return <GearPage searchParams={searchParams}><OlderNotes /></GearPage>;
}
