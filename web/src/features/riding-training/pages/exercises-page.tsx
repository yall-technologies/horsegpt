import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const exercisesMetadata: Metadata = { title: "Exercises" };

export async function ExercisesPage() {
  return <PageHeader title="Exercises" />;
}
