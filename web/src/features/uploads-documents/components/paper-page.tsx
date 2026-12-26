import type { Metadata } from "next";

export const paperMetadata: Metadata = { title: "Paper" };

export async function PaperPage({ params }: { params: Promise<{ id: string }> }) {
  await params;
  return null;
}
