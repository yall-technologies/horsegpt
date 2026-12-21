import type { Metadata } from "next";
import { PageHeader, ReportBlock } from "@core/ui";
import { OfflinePacket } from "./offline-packet";

export const packetMetadata: Metadata = { title: "Show-Day Packet" };

export function PacketPage() {
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="Show-Day Packet" sub="QR for the gate, saved on this phone until the barn has signal." />
      <OfflinePacket />
      <ReportBlock targetHref="/showday/packet" />
    </div>
  );
}
