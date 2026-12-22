// AX-P048: ShowDay entry readiness reads health_compliance_cert UUID edges.
export type CertEdge = {
  fromType: string;
  relationType: string;
  toUuid: string;
  isActive: boolean;
  validTo: string | null;
};

export function cogginsReady(horseUuid: string, edges: readonly CertEdge[], nowIso: string): boolean {
  return edges.some((edge) => {
    if (edge.toUuid !== horseUuid) return false;
    if (edge.fromType !== "health_compliance_cert") return false;
    if (edge.relationType !== "certifies") return false;
    if (!edge.isActive) return false;
    if (edge.validTo && edge.validTo <= nowIso) return false;
    return true;
  });
}

export function entryReady(input: {
  horseUuid: string;
  edges: readonly CertEdge[];
  waiverAttached: boolean;
  nowIso: string;
}): { ready: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!cogginsReady(input.horseUuid, input.edges, input.nowIso)) missing.push("coggins");
  if (!input.waiverAttached) missing.push("waiver");
  return { ready: missing.length === 0, missing };
}
