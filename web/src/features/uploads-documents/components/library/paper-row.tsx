import Link from "next/link";
import type { T } from "@core/i18n/index";
import { ButtonLink } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { longDate } from "@/lib/care-dates";
import type { LinkRef } from "../../domain/links";
import { previewOf, stateOf, type LibraryPaper } from "../../domain/library";
import { LinkEditor } from "../links/link-picker";
import { EndsOn, StateBadge, type Days } from "./paper-meta";

const ICON = { image: "photo", video: "video", pdf: "doc" } as const;
const YMD_LENGTH = 10;

/** One paper in the list: what it is, whose it is, and what it needs. */
export function PaperRow({ paper: p, links, days, t }: { paper: LibraryPaper; links: LinkRef[]; days: Days; t: T }) {
  const kind = previewOf(p.mime_type);
  const state = stateOf(p);
  const about = [p.kind_label, p.animal_name, t("papers.added", { date: longDate(p.created_at.slice(0, YMD_LENGTH)) })].filter(Boolean).join(" · ");
  const batch = p.batch_id ?? p.id;
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card p-2">
      <Link href={`/uploads/file/${p.id}`} className="flex min-h-16 items-center gap-3 rounded-[10px] px-2 py-2 text-ink no-underline hover:bg-side">
        <Icon name={kind ? ICON[kind] : p.mime_type.startsWith("image/") ? "photo" : "doc"} className="shrink-0 text-teal-dark" />
        <span className="grid min-w-0 flex-1 gap-1">
          <span className="flex min-w-0 items-center gap-1.5 font-semibold">
            {p.pinned && <><Icon name="pin" size={16} className="shrink-0 text-gold-ink" /><span className="sr-only">{t("papers.pinned")}</span></>}
            <span className="truncate">{p.name}</span>
          </span>
          <span className="text-[14.5px] text-muted">{about}</span>
          <span className="flex flex-wrap items-center gap-2 text-[14.5px] text-muted">
            {p.mine ? <StateBadge paper={p} t={t} /> : <span>{t("papers.from", { name: p.owner_name ?? "" })}</span>}
            <EndsOn endsOn={p.ends_on} days={days} t={t} />
            {p.shares > 0 && <span>{t("papers.sharedWith", { n: p.shares })}</span>}
          </span>
        </span>
        <Icon name="chevronRight" className="shrink-0 text-muted" />
      </Link>
      {(state === "retake" || state === "failed") && <p className="px-2 text-[15px]">{p.retake_tip ?? t("papers.unread")}</p>}
      {p.mine && state === "check" && <div className="px-2"><ButtonLink href={`/uploads/${batch}`} size="sm" variant="primary">{t("papers.checkLines")}</ButtonLink></div>}
      {p.mine && (
        <details className="px-2">
          <summary className="flex min-h-12 cursor-pointer items-center gap-1 text-[15px] text-muted">{t("papers.belongsTo", { names: links.map((l) => l.label).join(", ") || t("papers.nobody") })}</summary>
          <LinkEditor source="upload" sourceId={batch} initial={links} path="/uploads" />
        </details>
      )}
    </li>
  );
}
