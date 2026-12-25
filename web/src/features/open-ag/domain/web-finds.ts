import { persistVerifiedFind } from "./public-api.ts";

export type WebFindRow = {
  id: string; subject_ref: string; field: string; value: string;
  web_sources: { url_canonical: string; domain: string } | null;
};
export type WebFind = { id: string; about: string; says: string; url: string; site: string };

/** A find is shown only with the page it came from, over a safe link. */
export function webFinds(rows: readonly WebFindRow[]): WebFind[] {
  return rows.flatMap((r) => (r.web_sources && persistVerifiedFind(true, r.web_sources.url_canonical)
    ? [{ id: r.id, about: r.subject_ref, says: `${r.field.replaceAll("_", " ")}: ${r.value}`, url: r.web_sources.url_canonical, site: r.web_sources.domain }]
    : []));
}
