// Date-accurate co-owner splits from temporal owned_by edges (valid_from / valid_to).
export type OwnedByEdge = {
  ownerUuid: string;
  validFrom: string;
  validTo: string | null;
  shareBps: number;
};

const BARE_10_000 = 10_000;
const FULL_SHARE_BPS = BARE_10_000;

export function ownersOnDate(edges: readonly OwnedByEdge[], onDate: string): OwnedByEdge[] {
  return edges.filter((e) => e.validFrom <= onDate && (e.validTo === null || e.validTo > onDate));
}

export function splitCents(amountCents: number, edges: readonly OwnedByEdge[], onDate: string): { ownerUuid: string; cents: number }[] {
  const owners = ownersOnDate(edges, onDate);
  if (owners.length === 0) return [];
  const totalBps = owners.reduce((n, e) => n + (e.shareBps || FULL_SHARE_BPS), 0) || FULL_SHARE_BPS;
  return owners.map((e) => ({
    ownerUuid: e.ownerUuid,
    cents: Math.floor((amountCents * (e.shareBps || FULL_SHARE_BPS)) / totalBps),
  }));
}
