export type Edge = { relation: string; validTo: string | null; active: boolean };

export function closeTemporal(edges: Edge[], relation: "owned_by" | "boarded_at" | "leased_by", at: string): Edge[] {
  return edges.map((edge) => (
    edge.relation === relation && edge.active && !edge.validTo
      ? { ...edge, validTo: at, active: false }
      : edge
  ));
}
