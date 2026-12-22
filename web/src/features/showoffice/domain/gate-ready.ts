// AX-P081: ShowOffice gate QR consumes health_compliance_cert UUID edges.
export type CertEdge = {
  fromType: string;
  relationType: string;
  toUuid: string;
  isActive: boolean;
  validTo: string | null;
};

function cogginsReady(horseUuid: string, edges: readonly CertEdge[], nowIso: string): boolean {
  return edges.some((edge) => {
    if (edge.toUuid !== horseUuid) return false;
    if (edge.fromType !== "health_compliance_cert") return false;
    if (edge.relationType !== "certifies") return false;
    if (!edge.isActive) return false;
    if (edge.validTo && edge.validTo <= nowIso) return false;
    return true;
  });
}

export function gateQrReady(horseUuid: string, edges: readonly CertEdge[], nowIso: string, qrPayload: string): {
  open: boolean;
  reason: string;
} {
  if (!qrPayload.startsWith("showday:")) return { open: false, reason: "bad_qr" };
  if (!cogginsReady(horseUuid, edges, nowIso)) return { open: false, reason: "coggins" };
  return { open: true, reason: "ready" };
}
