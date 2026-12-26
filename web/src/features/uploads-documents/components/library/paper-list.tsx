import type { T } from "@core/i18n/index";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import type { LinkRef } from "../../domain/links";
import type { LibraryPaper, View } from "../../domain/library";
import { isFiltered, libraryHref, type LibraryQuery } from "./address";
import type { Days } from "./paper-meta";
import { PaperRow } from "./paper-row";
import { TrashRow } from "./trash-row";

const ADD = "/chat?attach=1";

function Nothing({ q, t }: { q: LibraryQuery; t: T }) {
  if (isFiltered(q)) return <EmptyState icon="search" title={t("papers.noMatch")} body={t("papers.noMatchBody")} action={{ label: t("papers.clear"), href: libraryHref({ view: q.view }) }} />;
  const view: Exclude<View, "missing"> = q.view === "missing" ? "all" : q.view;
  return <EmptyState icon="doc" title={t(`papers.empty.${view}`)} body={t(`papers.emptyBody.${view}`)} action={view === "all" ? { label: t("papers.addFiles"), href: ADD } : undefined} />;
}

/** One page of papers, with the way to the next and the one before. */
export function PaperList({ papers, more, links, q, days, t }: {
  papers: LibraryPaper[]; more: boolean; links: (p: LibraryPaper) => LinkRef[]; q: LibraryQuery; days: Days; t: T;
}) {
  if (!papers.length) return <Nothing q={q} t={t} />;
  return (
    <>
      {q.view === "trash" && <p className="mb-3 text-muted">{t("papers.trashHint")}</p>}
      <ul className="grid gap-2">
        {papers.map((p) => (q.view === "trash" ? <TrashRow key={p.id} paper={p} /> : <PaperRow key={p.id} paper={p} links={links(p)} days={days} t={t} />))}
      </ul>
      {(more || q.page > 1) && (
        <nav aria-label={t("papers.pages")} className="mt-4 flex gap-2">
          {q.page > 1 && <ButtonLink href={libraryHref({ ...q, page: q.page - 1 })} size="sm" icon="chevronLeft">{t("papers.newer")}</ButtonLink>}
          {more && <ButtonLink href={libraryHref({ ...q, page: q.page + 1 })} size="sm">{t("papers.older")}</ButtonLink>}
        </nav>
      )}
    </>
  );
}
