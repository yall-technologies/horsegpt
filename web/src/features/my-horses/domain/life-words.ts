// Whether a horse is active, retired or has died, in plain words.
export const LIFE = [["active", "Active"], ["retired", "Retired"], ["died", "Died"]] as const;
export type LifeStatus = (typeof LIFE)[number][0];
export type Life = { status: LifeStatus; since: string | null; about: string | null; tribute: string | null };
export const NO_LIFE: Life = { status: "active", since: null, about: null, tribute: null };
const YEAR_CHARS = "2000".length;

/** The words beside the horse's name: "Retired since 2021", "2001 to 2024", or null for an active horse. */
export function lifeWords(life: Life, foaled: string | number | null): string | null {
  const year = life.since?.slice(0, YEAR_CHARS);
  if (life.status === "retired") return year ? `Retired since ${year}` : "Retired";
  if (life.status !== "died") return null;
  const born = foaled ? String(foaled).slice(0, YEAR_CHARS) : null;
  if (born && year) return `Remembered, ${born} to ${year}`;
  return year ? `Remembered, died ${year}` : "Remembered";
}
