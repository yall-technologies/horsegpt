import { timeAgo } from "@features/social-feed";
import type { Message } from "../services/list-messages";
import type { PageReach } from "../services/page-reach";
import type { PageQuestion } from "../services/page-plus-reads";
import { MessageAttachments } from "./message-attachments";
import { QuestionCard } from "./question-card";

const VIEW = { lowData: false, livePhotos: true, speed: true };

// A page's updates, newest first, with their photos, video notes and voice (transcripts shown), questions, and the
// follower's translation. The page team also sees how many followers each one reached.
export function UpdateList({ rows, reach, empty, page, questions, translations, links }: {
  rows: Message[]; reach?: PageReach[]; empty: string; page?: string; questions?: Map<string, PageQuestion>;
  translations?: Map<string, string>; links?: Map<string, string>;
}) {
  const now = new Date();
  const by = new Map((reach ?? []).map((r) => [r.message_id, r]));
  if (rows.length === 0) return <p className="py-8 text-center text-muted">{empty}</p>;
  return (
    <ol className="grid gap-2" aria-label="Updates">
      {[...rows].reverse().map((m) => {
        const r = by.get(m.id);
        const q = questions?.get(m.id);
        const tr = translations?.get(m.id);
        return (
          <li key={m.id} className="grid gap-1 rounded-[16px] border border-line bg-card px-4 py-3">
            {(m.body || m.attachments.length === 0) && <p className="whitespace-pre-line text-[16.5px] long-text">{m.body || "Photo or file"}</p>}
            {tr && tr !== m.body && <p className="border-t border-line pt-2 text-[15.5px]"><span className="text-[13px] font-semibold text-muted">Translated · </span>{tr}</p>}
            {links && <MessageAttachments files={m.attachments} links={links} transcript={m.transcript} view={VIEW} />}
            {q && page && <QuestionCard page={page} q={q} />}
            <p className="text-[13.5px] text-muted">
              <time dateTime={m.sent_at}>{timeAgo(m.sent_at, now)}</time>
              {reach && <> · {m.sender_name}</>}
              {r && <> · reached <span className="num">{r.in_app_count}</span> in the app{r.text_count > 0 && <>, <span className="num">{r.text_count}</span> by text</>}</>}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
