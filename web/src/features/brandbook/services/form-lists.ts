import "server-only";
import type { BrandChoices } from "../data/choices";

/** The pick lists of the brand form: only barns the member may change things at. */
export const formLists = (c: BrandChoices) => ({
  species: c.species, places: c.places, notice: c.notice, barns: c.barns.filter((b) => b.edit).map((b) => ({ id: b.id, label: b.name })), horses: c.horses.map((h) => ({ id: h.id, label: h.line ? `${h.tag} (${h.line})` : h.tag })),
});
