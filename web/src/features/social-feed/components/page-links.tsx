import { ActionForm } from "@/components/community/action-form";
import { liveNumbers } from "@core/policy/live";
import { buttonClass } from "@core/ui/button";
import { saveLinks } from "../actions/save-links";
import { linkList, type PageLink } from "../data/links";
import { LINK_KINDS } from "../domain/links";
import { PageCode } from "./page-code";

const LABEL_MAX = 40, URL_MAX = 400;

function LinkForm({ rows, most, page }: { rows: PageLink[]; most: number; page: string | null }) {
  return (
    <ActionForm action={saveLinks} hidden={page ? { page } : undefined} submit="Save links" className="pb-4">
      <p className="text-[14.5px] text-muted">Every member can see these, phone numbers too.</p>
      {Array.from({ length: Math.max(most, rows.length) }, (_, i) => rows[i]).map((l, i) => (
        <fieldset key={l?.id ?? i} className="grid gap-2 sm:grid-cols-[9rem_1fr_1.4fr]"><legend className="sr-only">Link {i + 1}</legend>
          <select name="kind" aria-label={`What link ${i + 1} is`} defaultValue={l?.kind ?? "link"} className="input min-h-12">{LINK_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select>
          <input name="label" aria-label={`Words on link ${i + 1}`} maxLength={LABEL_MAX} defaultValue={l?.label} placeholder={i === 0 ? "Book a lesson" : ""} className="input min-h-12" />
          <input name="url" aria-label={`Address or phone number of link ${i + 1}`} maxLength={URL_MAX} defaultValue={l?.url.replace(/^tel:/, "")} placeholder={i === 0 ? "Web address or phone number" : ""} className="input min-h-12" /></fieldset>
      ))}
    </ActionForm>
  );
}

/** The buttons and links on a member's or page's own page, its code to scan, and for its owner the way to change them. */
export async function PageLinks({ owner, page, mine, name, path }: { owner: string; page: string | null; mine: boolean; name: string; path: string }) {
  const [links, { social_links_max: most }] = await Promise.all([linkList(owner, page), liveNumbers(["social_links_max"])]);
  if (!mine && !links.rows.length) return null;
  return (
    <section aria-label={`Links from ${name}`} className="grid gap-3">
      {links.rows.length > 0 && <ul className="flex flex-wrap gap-2">{links.rows.map((l) => <li key={l.id}><a href={l.url} {...(l.kind !== "call" && { target: "_blank", rel: "noopener noreferrer nofollow" })} className={buttonClass(l.kind === "link" ? "secondary" : "primary", "md")}>{l.label}</a></li>)}</ul>}
      {mine && <details className="rounded-[14px] border border-line bg-card px-4"><summary className="flex min-h-12 cursor-pointer items-center font-semibold">Links on my page and a code to scan</summary><LinkForm rows={links.rows} most={most} page={page} /><PageCode path={path} name={name} /></details>}
    </section>
  );
}
