import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const challengeMetadata: Metadata = { title: "Challenge" };

export async function ChallengePage() {
  return <PageHeader title="Challenge" />;
}
