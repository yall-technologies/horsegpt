import type { Metadata } from "next";
import { ContractScreen } from "@features/breeding-stallions/server";

export const metadata: Metadata = { title: "Breeding contract" };

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  return <ContractScreen id={(await params).id} />;
}
