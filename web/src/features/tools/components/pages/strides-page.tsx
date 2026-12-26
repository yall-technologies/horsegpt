import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "../back-link";
import { CourseTime } from "../calculators/course-time";
import { GroundPoles } from "../calculators/ground-poles";
import { StrideCalc } from "../calculators/strides";
import { Card } from "@core/ui/card";
import { PageHeader } from "@core/ui/page-header";
import { getUnits } from "../../data/units";

export const stridesMetadata: Metadata = { title: "Course walk and strides" };

export async function StridesPage() {
  const units = await getUnits();
  return (
    <>
      <BackLink />
      <PageHeader title="Course walk and strides" sub={<>How many canter strides fit between two fences or markers, and whether it rides short or long. Ground poles and course time are below. <Link href="/tools/settings">Change units</Link>.</>} />
      <div className="grid max-w-3xl gap-4" key={units}>
        <Card><StrideCalc units={units} /></Card>
        <Card><GroundPoles units={units} /></Card>
        <Card><CourseTime units={units} /></Card>
      </div>
    </>
  );
}
