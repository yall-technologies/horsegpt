export const RRF_K = 60;
export const PRECEDENCE_GROUND = 1;
export const PRECEDENCE_AMEND = 2;
export const PRECEDENCE_SEASON = 3;
export const PRECEDENCE_FAQ = 4;
export const CHUNK_LIMIT = 8;

export type VaultChunk = {
  id: string;
  notebookId: string;
  tenantId: string;
  visibility: "public" | "private";
  ruleCode: string;
  sectionTitle: string;
  pageNo: number;
  precedenceRank: number;
  seasonYear: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  orgLabel: string;
  body: string;
  sparseRank: number;
  denseRank: number;
};

export function citationOf(chunk: VaultChunk): string {
  return `[${chunk.orgLabel} · ${chunk.ruleCode} · Page ${chunk.pageNo} · ${chunk.effectiveFrom}]`;
}

export function rrfScore(chunk: VaultChunk, k = RRF_K): number {
  return 1 / (k + chunk.sparseRank) + 1 / (k + chunk.denseRank);
}

export function stillEffective(chunk: VaultChunk, today: string): boolean {
  return chunk.effectiveTo === null || chunk.effectiveTo >= today;
}

export function tenantCanRead(chunk: VaultChunk, tenantId: string): boolean {
  return chunk.visibility === "public" || chunk.tenantId === tenantId;
}

export function searchVault(chunks: readonly VaultChunk[], tenantId: string, today: string, query: string): VaultChunk[] {
  const q = query.toLowerCase();
  return chunks
    .filter((c) => tenantCanRead(c, tenantId) && stillEffective(c, today) && c.body.toLowerCase().includes(q))
    .sort((a, b) => a.precedenceRank - b.precedenceRank || rrfScore(b) - rrfScore(a))
    .slice(0, CHUNK_LIMIT);
}

export function answerWithCitation(chunks: readonly VaultChunk[], tenantId: string, today: string, query: string) {
  const hits = searchVault(chunks, tenantId, today, query);
  const top = hits[0];
  if (!top) return { refused: true as const, text: "I cannot answer without a cited rule." };
  return { refused: false as const, text: `${top.body} ${citationOf(top)}`, citation: citationOf(top), chunk: top };
}
