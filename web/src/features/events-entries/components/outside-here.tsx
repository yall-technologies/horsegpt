import Link from "next/link";
import { dateRange } from "@/lib/events-core";
import { horseNumbers } from "../data/owned-entries";
import type { CartHorse } from "../domain/entry-lines";
import { HandOff } from "./hand-off";
import { OutsideForm } from "./outside-form";
import { linkClass, Section } from "./section";

/** For events entered somewhere else: keep that entry with the rest, so the day, the draw and the fees are in one place. */
export async function OutsideHere({ event, rows, listed, horses, url }: {
  event: { id: string; slug: string; name: string; starts_on: string; ends_on: string | null }; rows: { id: string; class_name: string | null; horse_name: string | null }[]; listed: boolean; horses: CartHorse[]; url?: string | null;
}) {
  if (!listed && !rows.length) return null;
  const numbers = new Map((listed ? await horseNumbers(horses.map((h) => h.id)) : []).map((n) => [n.id, n]));
  return (
    <Section id="competing" title="Competing here?" sub="Enter on the show's own site, then keep it here with your other entries.">
      {rows.length > 0 && <ul className="grid gap-1">{rows.map((r) => <li key={r.id} className="rounded-[12px] bg-side px-4 py-2.5">{r.class_name ?? "Class not set"}{r.horse_name ? ` · ${r.horse_name}` : ""} <Link href="/events/mine" className={linkClass}>Open in My entries</Link></li>)}</ul>}
      {listed && (
        <details className="rounded-[14px] border border-line bg-card px-4 py-1">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Get your entry ready</summary>
          <div className="pb-3"><HandOff show={event.name} dates={dateRange(event.starts_on, event.ends_on)} url={url}
            horses={horses.map((h) => ({ id: h.id, label: h.label, registration: numbers.get(h.id)?.registry_ref ?? null, foalYear: numbers.get(h.id)?.foal_year ?? null }))} /></div>
        </details>
      )}
      <details className="rounded-[14px] border border-line bg-card px-4 py-1">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">I entered this show</summary>
        <div className="pb-3"><OutsideForm event={event} horses={horses} /></div>
      </details>
    </Section>
  );
}
