import { Badge } from "@core/ui";
import { STATE_WORDS, type StatusNotice } from "../domain/status-words";

const when = (s: string) => new Date(s).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago", timeZoneName: "short" });

/** One problem with everything staff wrote about it, newest first. */
export function StatusNoticeCard({ notice }: { notice: StatusNotice }) {
  return (
    <article className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="long-text">{notice.title}</h3>
        <Badge tone={notice.fixed_at ? "ok" : "warn"}>{notice.fixed_at ? STATE_WORDS.fixed : "Open"}</Badge>
      </div>
      <p className="text-[15px] text-muted">{notice.parts.join(", ")}. Started {when(notice.started_at)}.</p>
      <ol className="grid gap-2">
        {notice.updates.map((u) => (
          <li key={u.at} className="border-t border-line pt-2">
            <p className="text-[15px] font-semibold">{STATE_WORDS[u.state]} <span className="font-normal text-muted">{when(u.at)}</span></p>
            <p className="whitespace-pre-wrap long-text">{u.body}</p>
          </li>
        ))}
      </ol>
    </article>
  );
}
