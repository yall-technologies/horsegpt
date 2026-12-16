import type { Metadata } from "next";
import Link from "next/link";
import { RationForm } from "@/components/barn/ration-form";
import { PageHeader } from "@/components/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";
import { getUnits } from "@/lib/data/riding";

export const metadata: Metadata = { title: "Feed ration calculator" };

export default async function RationPage() {
  const [horses, units] = await Promise.all([listHorses(), getUnits()]);
  return (
    <>
      <PageHeader title="Feed ration calculator" sub={<>Daily hay, grain and water ranges, then a check of energy, protein, minerals and sugar. No scale? <Link href="/tools/weight">Estimate weight, body condition and crest</Link>.</>} />
      <RationForm horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} unit={units.weight} />
    </>
  );
}
