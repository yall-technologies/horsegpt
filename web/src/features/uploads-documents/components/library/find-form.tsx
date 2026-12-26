import Link from "next/link";
import type { T } from "@core/i18n/index";
import { Button } from "@core/ui/button";
import type { PaperKind } from "../../domain/library";
import { FIELD } from "../../config/limits";
import { isFiltered, libraryHref, type LibraryQuery } from "./address";

type Choice = { id: string; name: string };

/** Search and filters. A plain form, so it works before the page has finished loading. */
export function FindForm({ q, kinds, horses, t }: { q: LibraryQuery; kinds: PaperKind[]; horses: Choice[]; t: T }) {
  return (
    <form action="/uploads" role="search" className="mb-4 grid gap-2">
      {q.view !== "all" && <input type="hidden" name="view" value={q.view} />}
      <div className="flex gap-2">
        <label htmlFor="papers-q" className="sr-only">{t("papers.find")}</label>
        <input id="papers-q" name="q" type="search" defaultValue={q.words} maxLength={FIELD.line} placeholder={t("papers.find")} className="input min-w-0 flex-1" />
        <Button type="submit" icon="search">{t("papers.search")}</Button>
      </div>
      <details open={Boolean(q.kind || q.horse)} className="rounded-[14px] border border-line bg-card px-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">{t("papers.filters")}</summary>
        <div className="grid gap-3 pb-4 md:grid-cols-2">
          <div className="field">
            <label htmlFor="papers-kind">{t("papers.kind")}</label>
            <select id="papers-kind" name="kind" defaultValue={q.kind ?? ""} className="input">
              <option value="">{t("papers.anyKind")}</option>
              {kinds.map((k) => <option key={k.code} value={k.code}>{k.label}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="papers-horse">{t("papers.horse")}</label>
            <select id="papers-horse" name="horse" defaultValue={q.horse ?? ""} className="input">
              <option value="">{t("papers.anyHorse")}</option>
              {horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </div>
          <Button type="submit" size="sm" className="justify-self-start">{t("papers.show")}</Button>
        </div>
      </details>
      {isFiltered(q) && <Link href={libraryHref({ view: q.view })} className="inline-flex min-h-12 items-center justify-self-start font-semibold text-teal underline">{t("papers.clear")}</Link>}
    </form>
  );
}
