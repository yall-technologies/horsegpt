import type { Metadata } from "next";
import Link from "next/link";
import { horseLabel, myHorses } from "@/lib/data/breeding";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { ColorCalculator } from "@/components/breeding/color-calculator";

export const metadata: Metadata = { title: "Foal color calculator" };

// Foal color and genetics calculator. The math runs in the browser (lib/breeding/color.ts); my horses fill in a parent.
export default async function ColorPage({ searchParams }: { searchParams: Promise<{ sire?: string; dam?: string; sp?: string; dp?: string }> }) {
  const sp = await searchParams;
  const horses = await myHorses();
  return (
    <div className="mx-auto grid max-w-[1000px] gap-4">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title="Foal color calculator" sub="Each parent's color and any gene tests in; every foal color with its chance and genes out." />
      <ColorCalculator horses={horses.rows.map((h) => ({ id: h.id, label: horseLabel(h), color: h.color, sex: h.sex }))}
        initial={{ sire: sp.sire, dam: sp.dam, sp: sp.sp, dp: sp.dp }} />
    </div>
  );
}
