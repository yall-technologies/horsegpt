/** Reads the preset form: the name members see, a short line under it, on/off and its place in the list. */
export type AiPresetInput = { slug: string; label: string; description: string; enabled: boolean; sort: number };
const SORT_MAX = 10_000;
const LABEL = { min: 2, max: 40 } as const;
const DESCRIPTION_MAX = 200;

export function parseAiPreset(get: (k: string) => string | null): AiPresetInput | { error: string } {
  const slug = (get("slug") ?? "").trim();
  const label = (get("label") ?? "").trim();
  const description = (get("description") ?? "").trim();
  const sort = Number((get("sort") ?? "").trim());
  if (!/^[a-z][a-z0-9-]{1,29}$/.test(slug)) return { error: "That preset can't be found. Reload the page." };
  if (label.length < LABEL.min || label.length > LABEL.max) return { error: "The name members see is 2 to 40 letters." };
  if (description.length > DESCRIPTION_MAX) return { error: "Keep the line under the name to 200 letters." };
  if (!Number.isInteger(sort) || sort < 0 || sort > SORT_MAX) return { error: "Order is a whole number from 0 to 10000." };
  return { slug, label, description, enabled: get("enabled") === "true", sort };
}
