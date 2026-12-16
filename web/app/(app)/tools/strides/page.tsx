import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/tools/back-link";
import { StrideCalc } from "@/components/tools/stride-calc";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getUnits } from "@/lib/data/tools";

export const metadata: Metadata = { title: "Course walk and strides" };

export default async function StridesPage() {
  const units = await getUnits();
  return (
    <>
      <BackLink />
      <PageHeader title="Course walk and strides" sub={<>How many canter strides fit between two fences or markers, and whether it rides short or long. <Link href="/tools/settings">Change units</Link>.</>} />
      <Card className="max-w-3xl" key={units}><StrideCalc units={units} /></Card>
    </>
  );
}
