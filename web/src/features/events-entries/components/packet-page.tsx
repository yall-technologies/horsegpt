import type { Metadata } from "next";
import { EmptyState, EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { OfflinePacket } from "./offline-packet";
import { loadPacket } from "../data/load-showday";

export const packetMetadata: Metadata = { title: "Show-Day Packet" };

export async function PacketPage() {
  const data = await loadPacket();
  const entityUuid = data.horse?.id ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="Show-Day Packet" sub="QR for the gate, saved on this phone until the barn has signal." />
      {data.failed ? (
        <ErrorState title="Couldn't load Show-Day Packet" body="Live packet or show rows didn't load. Refresh and try again." />
      ) : null}
      <EntityShell entityType={data.horse ? "animal" : "person"} entityUuid={entityUuid} title={data.horseName} role={data.horse ? "Horse" : "Rider"} claimed={Boolean(data.horse)}>
        {data.horse && data.show ? (
          <OfflinePacket horseUuid={data.horse.id} showId={data.show.id} qr={data.qr} />
        ) : (
          <EmptyState title="Packet needs a horse and a show" body="Enter a show on ShowDay, then save the gate QR here." action={{ label: "Open ShowDay", href: "/showday" }} />
        )}
      </EntityShell>
      <ReportBlock targetHref="/showday/packet" />
    </div>
  );
}
