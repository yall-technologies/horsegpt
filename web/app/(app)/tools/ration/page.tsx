import type { Metadata } from "next";
import { RationForm } from "@/components/barn/ration-form";
import { PageHeader } from "@/components/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";
import { getUnits } from "@/lib/data/riding";

export const metadata: Metadata = { title: "Feed ration calculator" };

export default async function RationPage() {
  const [horses, units] = await Promise.all([listHorses(), getUnits()]);
  return (
    <>
      <PageHeader title="Feed ration calculator" sub="Daily hay, grain and water ranges for a healthy adult horse, from its weight and work." />
      <RationForm horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} unit={units.weight} />
    </>
  );
}
