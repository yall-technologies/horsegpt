// What a set of books owns and owes, at the values the member typed. Pure.
export const OWN_KINDS = { horse: "Horse", land: "Land", building: "Building", vehicle: "Truck or trailer", equipment: "Tack and equipment", feed: "Feed and hay on hand", cash: "Cash and bank", other_own: "Something else owned" } as const;
export const OWE_KINDS = { mortgage: "Mortgage", loan: "Loan", card: "Credit card", other_owe: "Something else owed" } as const;
export const ASSET_KINDS = { ...OWN_KINDS, ...OWE_KINDS } as const;
export type AssetKind = keyof typeof ASSET_KINDS;
export const ASSET_KEYS = Object.keys(ASSET_KINDS) as AssetKind[];
export const sideOf = (kind: AssetKind): "own" | "owe" => (kind in OWE_KINDS ? "owe" : "own");

export type Asset = { id: string; side: "own" | "owe"; kind: AssetKind; name: string; animalId: string | null; cents: number; costCents: number | null; boughtOn: string | null; paymentCents: number | null; ratePct: number | null; notes: string | null };

export function netWorth(assets: readonly Pick<Asset, "side" | "cents">[]) {
  const sum = (side: "own" | "owe") => assets.reduce((n, a) => n + (a.side === side ? a.cents : 0), 0);
  return { own: sum("own"), owe: sum("owe"), difference: sum("own") - sum("owe") };
}
