import type { Evidence } from "@/lib/data/community-board";
import { Icon } from "@/components/ui/icons";

const size = (n: number) => (n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

// Proof sent with a claim: files (opened through short-lived private links) and a web link.
export function EvidenceList({ evidence, link }: { evidence: Evidence[]; link: string | null }) {
  if (!evidence.length && !link) return <p className="rounded-[12px] border border-dashed border-[#9AA3A1] px-3.5 py-3 text-[15.5px]">No proof was sent. Claims without proof go to whoever added the record as a question.</p>;
  return (
    <ul className="grid gap-2">
      {evidence.map((e) => (
        <li key={e.path} className="flex min-h-14 items-center gap-3 rounded-[12px] border border-line bg-card px-3.5 py-2">
          <Icon name={e.kind === "photo" ? "photo" : "file"} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            {e.url ? <a href={e.url} target="_blank" rel="noreferrer" className="font-semibold long-text">{e.name}</a> : <span className="font-semibold long-text">{e.name}</span>}
            <span className="block text-[14px] text-muted">{e.kind === "photo" ? "Photo" : e.kind === "pdf" ? "PDF" : "File"} · {size(e.size)}</span>
          </span>
        </li>
      ))}
      {link && (
        <li className="flex min-h-14 items-center gap-3 rounded-[12px] border border-line bg-card px-3.5 py-2">
          <Icon name="link" className="shrink-0 text-muted" />
          <a href={link} target="_blank" rel="noreferrer" className="min-w-0 break-all font-semibold">{link.replace(/^https?:\/\//, "")}</a>
        </li>
      )}
    </ul>
  );
}
