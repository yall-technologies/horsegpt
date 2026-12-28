import type { AdminAppRow } from "./admin-types";

const TEXT_FIELDS = ["name", "tagline", "description", "category", "icon", "tone", "approval"] as const;
const tidy = (v: string) => v.replaceAll("\r\n", "\n").trim();

/** Only what the form changed, compared with the row as it stands now. */
export function appPatch(row: AdminAppRow, form: FormData): Record<string, string | number | boolean | null> {
  const patch: Record<string, string | number | boolean | null> = {};
  for (const field of TEXT_FIELDS) {
    const sent = form.get(field);
    if (typeof sent === "string" && tidy(sent) !== tidy(row[field])) patch[field] = tidy(sent);
  }
  // An unticked box sends nothing, so a box is only read when the form says it was on the page.
  for (const field of ["in_store", "pinnable"] as const) {
    if (!form.has(`has_${field}`)) continue;
    const ticked = form.has(field);
    if (ticked !== row[field]) patch[field] = ticked;
  }
  const pin = form.get("default_pin");
  if (typeof pin === "string") {
    const place = pin === "" ? null : Number(pin);
    if (place !== row.default_pin) patch.default_pin = place;
  }
  return patch;
}
