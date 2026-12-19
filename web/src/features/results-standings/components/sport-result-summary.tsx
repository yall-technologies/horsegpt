import { Badge } from "@core/ui/badge";
import type { ReactNode } from "react";
import { STATUS_WORDS, sportLabel, type UploadSport } from "../domain/sport-results-core";
import type { SportResult } from "../domain/sport-types";
import { ORDINAL } from "../config/limits";

const TONE = { pending: "warn", approved: "ok", rejected: "danger", disputed: "warn" } as const;

function host(u: string) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "link";
  }
}

function ord(n: number) {
  const teen = n % 100 >= ORDINAL.teenFirst && n % 100 <= ORDINAL.teenLast;
  const end = teen ? "th" : n % ORDINAL.base === 1 ? "st" : n % ORDINAL.base === 2 ? "nd" : n % ORDINAL.base === ORDINAL.third ? "rd" : "th";
  return `${n}${end}`;
}

// One member-added result: what it says, where it comes from, and its review status in words.
// The trust chip comes from the caller (uploads-documents owns it), so this file needs no import from that app (no import loop).
export function SportResultSummary({ r, sports, showSport, trust }: { r: SportResult; sports: UploadSport[]; showSport?: boolean; trust?: ReactNode }) {
  const sport = sports.find((s) => s.id === r.discipline_id);
  const extras = [
    r.score_text && `${sport?.score ?? "Score"}: ${r.score_text}`,
    r.money != null && `$${Number(r.money).toLocaleString("en-US")}`,
    r.extra_person && `${sport?.extra ?? "Also"}: ${r.extra_person}`,
  ].filter(Boolean);
  return (
    <div className="grid gap-1.5">
      <p className="text-[18px] font-semibold">
        {r.place ? `${ord(r.place)} · ` : ""}{r.horse_name}{r.rider_name ? ` · ${r.rider_name}` : ""}
      </p>
      <p className="text-muted">
        {showSport && <>{sportLabel(r.discipline_id, sports)} · </>}{r.event_name}{r.class_name ? ` · ${r.class_name}` : ""} · {r.event_date}{r.location ? ` · ${r.location}` : ""}
      </p>
      {extras.length > 0 && <p className="text-[15px]">{extras.join(" · ")}</p>}
      <p className="text-[15px]">
        Source: {r.source_url && <a href={r.source_url} target="_blank" rel="noopener noreferrer nofollow">{host(r.source_url)}</a>}
        {r.source_url && r.source_note ? " · " : ""}{r.source_note}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={TONE[r.status]}>{STATUS_WORDS[r.status]}</Badge>
        {trust}
        <span className="text-[14px] text-muted">Added by a member</span>
      </div>
      {r.review_note && <p className="text-[15px] text-muted">Reviewer: {r.review_note}</p>}
    </div>
  );
}
