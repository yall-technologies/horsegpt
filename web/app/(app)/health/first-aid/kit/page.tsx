import type { Metadata } from "next";
import Link from "next/link";
import { FirstAidKit } from "@/components/health/first-aid-kit";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "First-aid kit checklist" };

export default function KitPage() {
  return (
    <>
      <p className="mt-1"><Link href="/health/first-aid">All first aid guides</Link></p>
      <PageHeader title="First-aid kit checklist" sub="What to keep where anyone at the barn can find it." />
      <FirstAidKit />
    </>
  );
}
