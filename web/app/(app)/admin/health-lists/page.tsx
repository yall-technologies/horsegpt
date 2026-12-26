import type { Metadata } from "next";
import { requireAdmin } from "@features/admin-support/server";
import { ListsPage } from "@features/horse-health/server";

export const metadata: Metadata = { title: "Health lists" };
export default async function Page({ searchParams }: { searchParams: Promise<{ list?: string }> }) {
  await requireAdmin();
  return <ListsPage {...await searchParams} />;
}
