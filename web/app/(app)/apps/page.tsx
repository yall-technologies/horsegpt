import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { AppLibrary } from "@features/app-shell";

export const metadata: Metadata = { title: "Apps" };

export default function AppsPage() {
  return (
    <div className="grid gap-2">
      <PageHeader title="Apps" />
      <AppLibrary />
    </div>
  );
}
