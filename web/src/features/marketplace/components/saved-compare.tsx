import Link from "next/link";
import { Fragment } from "react";
import { ageLabel, placeLine, priceLabel, SECTION_LABEL, sectionOf, titleWord } from "@/lib/market/core";
import type { SavedAd } from "../data/saved-reads";
import { linkClass, Section } from "./section";

type Ad = NonNullable<SavedAd["full"]>;
const ROWS: [string, (a: Ad) => string | null][] = [
  ["Price", (a) => priceLabel(a.price_cents, a.price_mode, a.kind)],
  ["Section", (a) => SECTION_LABEL[sectionOf(a.kind, a.details.category)]],
  ["Age", (a) => ageLabel(a.foal_year)],
  ["Sex", (a) => titleWord(a.sex)],
  ["Breed", (a) => a.breed],
  ["Color", (a) => a.color],
  ["Height in hands", (a) => (a.height_hands == null ? null : String(a.height_hands))],
  ["Discipline", (a) => a.disciplines.join(", ")],
  ["Sire", (a) => a.sire],
  ["Dam", (a) => a.dam],
  ["Condition", (a) => (typeof a.details.condition === "string" ? a.details.condition : null)],
  ["Place", (a) => placeLine(a)],
  ["Video", (a) => (a.video_url ? "Yes" : "No")],
  ["Records shared", (a) => (a.share_records ? "Yes" : "No")],
];

// Saved ads side by side. Each fact has its own line above the columns, so it fits a phone without sliding sideways.
export function CompareTable({ ads }: { ads: Ad[] }) {
  const rows = ROWS.map(([label, read]) => ({ label, values: ads.map(read) })).filter((r) => r.values.some(Boolean));
  const cell = "border-l border-line px-2 py-1.5 align-top first:border-l-0";
  return (
    <Section id="compare" title="Side by side">
      <Link href="/market/saved" className={`${linkClass} inline-flex min-h-11 items-center justify-self-start`}>Close comparison</Link>
      <div className="rounded-[16px] border border-line bg-card">
        <table className="w-full table-fixed border-collapse text-[14.5px] [overflow-wrap:anywhere]">
          <thead>
            <tr>{ads.map((a) => <th key={a.id} scope="col" className={`${cell} text-left`}><Link href={`/market/${a.id}`} className={linkClass} data-no-translate>{a.title}</Link></th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Fragment key={r.label}>
                <tr className="border-t border-line bg-side"><th scope="colgroup" colSpan={ads.length} className="px-2 py-1 text-left text-[13px] uppercase tracking-wide text-muted">{r.label}</th></tr>
                <tr>{r.values.map((v, i) => <td key={ads[i]!.id} className={cell}>{v || "Not said"}</td>)}</tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
