import Link from "next/link";
import type { CartHorse } from "../domain/entry-lines";
import { OutsideForm } from "./outside-form";
import { linkClass, Section } from "./section";

/** For events entered somewhere else: keep that entry with the rest, so the day, the draw and the fees are in one place. */
export function OutsideHere({ event, rows, listed, horses }: { event: { id: string; slug: string; starts_on: string }; rows: { id: string; class_name: string | null; horse_name: string | null }[]; listed: boolean; horses: CartHorse[] }) {
  if (!listed && !rows.length) return null;
  return (
    <Section id="competing" title="Competing here?" sub="Enter on the show's own site, then keep it here with your other entries.">
      {rows.length > 0 && <ul className="grid gap-1">{rows.map((r) => <li key={r.id} className="rounded-[12px] bg-side px-4 py-2.5">{r.class_name ?? "Class not set"}{r.horse_name ? ` · ${r.horse_name}` : ""} <Link href="/events/mine" className={linkClass}>Open in My entries</Link></li>)}</ul>}
      <details className="rounded-[14px] border border-line bg-card px-4 py-1">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">I entered this show</summary>
        <div className="pb-3"><OutsideForm event={event} horses={horses} /></div>
      </details>
    </Section>
  );
}
