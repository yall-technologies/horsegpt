// Small checks every calculator shares.
export const positive = (v: number) => Number.isFinite(v) && v > 0;
/** Heavier than this is a typing mistake, not a horse. */
export const HEAVIEST_HORSE_LB = 3500;
export const isHorseWeight = (lb: number) => positive(lb) && lb <= HEAVIEST_HORSE_LB;
export const pctOf = (v: number, pct: number) => (v * pct) / 100;
