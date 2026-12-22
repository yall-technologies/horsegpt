export type TemporalEdge = {
  fromUuid: string;
  relationType: "ridden_by" | "trained_by" | string;
  toUuid: string;
  validTo: string | null;
  isActive: boolean;
};

export function closePriorEdge(edges: readonly TemporalEdge[], horseUuid: string, relation: string, nowIso: string): TemporalEdge[] {
  return edges.map((edge) => {
    if (edge.fromUuid === horseUuid && edge.relationType === relation && edge.isActive && !edge.validTo) {
      return { ...edge, validTo: nowIso, isActive: false };
    }
    return edge;
  });
}

export function activeEdge(edges: readonly TemporalEdge[], horseUuid: string, relation: string): TemporalEdge | null {
  return edges.find((edge) => edge.fromUuid === horseUuid && edge.relationType === relation && edge.isActive && !edge.validTo) ?? null;
}
