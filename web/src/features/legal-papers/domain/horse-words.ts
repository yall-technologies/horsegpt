export type OwnHorse = { id: string; name: string; barn_name: string | null; foal_year: number | null; color: string | null; breed: string | null; sex: string | null; registry_ref: string | null; markings: string | null };

export const shortName = (h: OwnHorse) => h.barn_name?.trim() || h.name;
/** The horse the way a contract names it: enough to tell it from any other. Only facts from its own page. */
export function horseWords(h: OwnHorse): string {
  const barn = h.barn_name?.trim() && h.barn_name.trim() !== h.name ? `, called ${h.barn_name.trim()}` : "";
  const facts = [h.foal_year && `foaled ${h.foal_year}`, [h.color, h.breed, h.sex].filter(Boolean).join(" "), h.markings, h.registry_ref && `registration ${h.registry_ref}`].filter(Boolean);
  return `${h.name}${barn}${facts.length ? ` (${facts.join(", ")})` : ""}`;
}
