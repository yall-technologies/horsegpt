import type { Metadata } from "next";
import { ComeBack, requireAdmin } from "@features/admin-support/server";
import { RealTimeCommandCenter } from "@/components/admin/RealTimeCommandCenter";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Live numbers · Admin",
};

export default async function AdminCommandCenterPage() {
  await requireAdmin();
  return (
    <>
      <RealTimeCommandCenter />
      <ComeBack />
    </>
  );
}
