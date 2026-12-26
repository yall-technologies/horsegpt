import type { Metadata } from "next";
import { EditMadeAppPage } from "@features/app-store/server";

export const metadata: Metadata = { title: "Change your app" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EditMadeAppPage id={(await params).id} />;
}
