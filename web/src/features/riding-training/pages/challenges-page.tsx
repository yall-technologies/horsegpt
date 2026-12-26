import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const challengesMetadata: Metadata = { title: "Challenges" };

export async function ChallengesPage() {
  return <PageHeader title="Challenges" />;
}
