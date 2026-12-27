// Land measuring on a round earth. Corners are [longitude, latitude].
export type Corner = [number, number];
const RADIUS_M = 6_371_008.8, ACRE_M2 = 4_046.8564224, HALF_TURN = 180, MIN_CORNERS = 3;
const rad = (d: number) => (d * Math.PI) / HALF_TURN;

export function acresOf(corners: readonly Corner[]): number {
  if (corners.length < MIN_CORNERS) return 0;
  const sum = corners.reduce((t, [x1, y1], i) => {
    const [x2, y2] = corners[(i + 1) % corners.length] as Corner;
    return t + rad(x2 - x1) * (2 + Math.sin(rad(y1)) + Math.sin(rad(y2)));
  }, 0);
  return Math.abs((sum * RADIUS_M * RADIUS_M) / 2) / ACRE_M2;
}
/** Tenths under 100 acres, whole acres above. */
export const acresWords = (acres: number): string => `${acres.toLocaleString("en-US", { maximumFractionDigits: acres < 100 ? 1 : 0 })} acres`;
