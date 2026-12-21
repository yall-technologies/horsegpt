import type { Metadata } from "next";
import { PageHeader, ReportBlock } from "@core/ui";
import { gateQrReady } from "../domain/gate-ready";

export const gateMetadata: Metadata = { title: "ShowOffice gate" };

const HORSE = "11111111-1111-4111-8111-111111111111";
const EDGES = [{
  fromType: "health_compliance_cert",
  relationType: "certifies",
  toUuid: HORSE,
  isActive: true,
  validTo: null,
}];

export function GatePage() {
  const gate = gateQrReady(HORSE, EDGES, "2026-06-13T12:00:00.000Z", `showday:${HORSE}`);
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="Gate QR" sub="Offline check-in reads the Coggins cert edge before the horse runs." />
      <p className="text-[15px]">Gate: {gate.open ? "open" : gate.reason}</p>
      <ReportBlock targetHref="/showoffice/gate" />
    </div>
  );
}
