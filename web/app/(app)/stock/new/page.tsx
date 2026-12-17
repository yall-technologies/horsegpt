import type { Metadata } from "next";
import Link from "next/link";
import { StockForm } from "@/components/stock/forms";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Add an animal" };

export default function NewStock() {
  return (
    <>
      <p className="mb-2"><Link href="/stock" className="underline">Back to cattle and stock</Link></p>
      <PageHeader title="Add an animal" sub="Cattle, goats, dogs, cats, chickens or any other animal. Only the tag is needed; add the rest later." />
      <Card><StockForm /></Card>
    </>
  );
}
