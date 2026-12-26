// The basket kept on this device, one per member and shop: only which size and how many. Prices are never kept here.
export type BasketLine = { variant: string; qty: number };

/** The database's own limits on one order. */
export const BASKET_MAX_LINES = 100;
export const BASKET_MAX_QTY = 9999;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const basketKey = (member: string, shop: string) => `horsegpt-basket-${member}-${shop}`;
const fit = (qty: number) => Math.min(BASKET_MAX_QTY, Math.max(0, Math.floor(qty)));

/** Only well-formed lines come out, so a broken or old saved basket is just a smaller basket. */
export function cleanBasket(rows: unknown): BasketLine[] {
  if (!Array.isArray(rows)) return [];
  const out = new Map<string, number>();
  for (const row of rows as { variant?: unknown; qty?: unknown }[]) {
    if (!row || typeof row.variant !== "string" || !ID.test(row.variant) || typeof row.qty !== "number" || !Number.isFinite(row.qty)) continue;
    const qty = fit((out.get(row.variant) ?? 0) + row.qty);
    if (qty > 0) out.set(row.variant, qty);
  }
  return [...out].slice(0, BASKET_MAX_LINES).map(([variant, qty]) => ({ variant, qty }));
}

export function parseBasket(raw: string | null | undefined): BasketLine[] {
  try {
    return cleanBasket(JSON.parse(raw ?? "[]"));
  } catch {
    return [];
  }
}

export const addToBasket = (lines: BasketLine[], variant: string, qty: number): BasketLine[] => cleanBasket([...lines, { variant, qty }]);

/** Sets how many; none takes the line out. */
export const setQty = (lines: BasketLine[], variant: string, qty: number): BasketLine[] =>
  lines.map((l) => (l.variant === variant ? { variant, qty: fit(qty) } : l)).filter((l) => l.qty > 0);

export const basketCount = (lines: BasketLine[]) => lines.reduce((n, l) => n + l.qty, 0);
