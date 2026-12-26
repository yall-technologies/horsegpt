import type { Metadata } from "next";
import { AdminAppPage } from "@features/app-store/server";

export const metadata: Metadata = { title: "Edit an app" };
export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  return <AdminAppPage appKey={(await params).key} />;
}
