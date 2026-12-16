import type { Metadata } from "next";
import Link from "next/link";
import { WeightTools } from "@/components/barn/weight-tools";
import { PageHeader } from "@/components/ui/page-header";
import { getUnits } from "@/lib/data/riding";

export const metadata: Metadata = { title: "Weight and body condition" };

export default async function WeightPage() {
  const units = await getUnits();
  return (
    <>
      <PageHeader title="Weight and body condition" sub={<>Weight from a tape, body condition 1 to 9, and cresty neck score. Next: the <Link href="/tools/ration">feed ration calculator</Link>.</>} />
      <WeightTools unit={units.weight} />
    </>
  );
}
