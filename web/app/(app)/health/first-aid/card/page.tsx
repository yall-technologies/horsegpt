import type { Metadata } from "next";
import Link from "next/link";
import { EmergencyCard, type CardHorse } from "@/components/health/emergency-card";
import { PageHeader } from "@core/ui/page-header";
import { callName, listCurrentHorses } from "@/lib/data/care";
import { listReadingsForHorses } from "@/lib/data/health";
import { healthLists } from "@features/horse-health/server";
import { AGE_GROUPS, ageGroupFor, baselineOf, series, vitalSpec, type VitalKey } from "@/lib/vitals";

export const metadata: Metadata = { title: "Emergency card" };

const ROWS: { key: VitalKey; label: string; unit: string }[] = [
  { key: "temp", label: "Temperature", unit: "°F" }, { key: "pulse", label: "Pulse", unit: "beats a minute" }, { key: "resp", label: "Breathing", unit: "breaths a minute" },
];

export default async function CardPage() {
  const [{ rows }, { vitals: ranges }] = await Promise.all([listCurrentHorses(), healthLists()]), horses = rows.slice(0, 20);
  const year = new Date().getFullYear();
  const reads = await listReadingsForHorses(horses.map((h) => h.id));
  const cards: CardHorse[] = horses.map((h) => {
    const rows = reads.byHorse.get(h.id) ?? [];
    const age = ageGroupFor(h.foalYear, year);
    return {
      id: h.id, name: callName(h), ageWords: AGE_GROUPS.find((a) => a.key === age)?.label.toLowerCase() ?? "adult",
      usual: ROWS.map((r) => {
        const b = baselineOf(series(rows, r.key).map((p) => p.value), r.key);
        const s = vitalSpec(r.key, age, ranges);
        const d = r.key === "temp" ? 1 : 0;
        return b ? { label: r.label, range: `${b.lo.toFixed(d)} to ${b.hi.toFixed(d)} ${r.unit}`, basis: `this horse's own, from ${b.n} readings` }
          : { label: r.label, range: `${s.low} to ${s.high} ${r.unit}`, basis: "textbook range for its age" };
      }),
    };
  });
  return (
    <>
      <p className="mt-1 print:hidden"><Link href="/health/first-aid">All first aid guides</Link></p>
      <div className="print:hidden"><PageHeader title="Emergency card" sub="Fill it in once, print it, and hang it by the stalls." /></div>
      <EmergencyCard horses={cards} barn="" ranges={ranges} />
    </>
  );
}
