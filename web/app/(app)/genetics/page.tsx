import type { Metadata } from "next";
import { GeneticsCalc } from "@/components/riding/genetics-calc";
import { PageHeader } from "@/components/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";

export const metadata: Metadata = { title: "Foal color calculator" };

// Foal color and genetics calculator. The maths runs on the phone (lib/genetics.ts); horses can fill in a parent.
export default async function GeneticsPage() {
  const horses = await listHorses();
  return (
    <>
      <PageHeader title="Foal color calculator" sub="Pick the sire and dam by color, from your horses, or by tested genes. See the odds of each foal color." />
      {horses.failed && <p role="alert" className="mb-4 rounded-[12px] border border-[#E7B8B1] bg-error-soft p-3">Your horses didn&apos;t load, so you can&apos;t fill in a parent from them right now. Colors and genes still work.</p>}
      <GeneticsCalc horses={horses.rows.map((h) => ({ id: h.id, name: callName(h), color: h.color, sex: h.sex }))} />
    </>
  );
}
