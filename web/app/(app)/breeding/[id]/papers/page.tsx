import type { Metadata } from "next";
import { PapersScreen } from "@features/breeding-stallions/server";

export const metadata: Metadata = { title: "Foal papers" };

export default async function PapersPage({ params }: { params: Promise<{ id: string }> }) {
  return <PapersScreen id={(await params).id} />;
}
