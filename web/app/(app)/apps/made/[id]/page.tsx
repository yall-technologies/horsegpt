import type { Metadata } from "next";
import { MadeAppPage } from "@features/app-store/server";

export const metadata: Metadata = { title: "Member-made app" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <MadeAppPage id={(await params).id} />;
}
