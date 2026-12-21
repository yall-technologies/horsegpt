export type DnaPrice = { labKey: string; labLabel: string; priceCents: number; deliversPdf: boolean };

export function dnaQuote(prices: DnaPrice[], labKey: string): DnaPrice | null {
  return prices.find((row) => row.labKey === labKey) ?? null;
}

export function vglPapersReady(order: { labKey: string; papersPdfPath: string | null }): boolean {
  return order.labKey === "uc_davis_vgl" && Boolean(order.papersPdfPath);
}
