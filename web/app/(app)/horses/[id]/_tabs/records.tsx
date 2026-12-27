import { fmtDay } from "@/lib/care-dates";
import type { HorseRecord } from "@/lib/data/horses";
import type { Loaded } from "@core/data/safe";
import { RemoveFileButton } from "@/components/horses/remove-file-button";
import { EmptyState, Icon } from "@core/ui";

const RECORD_COPY = {
  health: { title: "No health records yet", icon: "shield", body: "Shots, Coggins, farrier visits and vet notes for this horse show here." },
  results: { title: "No results yet", icon: "ribbon", body: "Runs, placings and times for this horse show here." },
  files: { title: "No files yet", icon: "file", body: "Papers, Coggins, X-rays and photos for this horse show here." },
} as const;

export async function RecordsTab({ what, horse, isMine, load }: {
  what: keyof typeof RECORD_COPY; horse: HorseRecord; isMine: boolean;
  load: Promise<Loaded<Record<string, string | boolean | null | undefined>>>;
}) {
  const res = await load;
  const copy = RECORD_COPY[what];
  if (res.state === "error") return <p role="alert" className="error-box">These records didn&rsquo;t load. Reload the page to try again.</p>;
  if (res.rows.length === 0) {
    return (
      <EmptyState icon={copy.icon} title={copy.title}
        body={<>{copy.body} {isMine ? (what === "files" ? "Add the first one above." : "Your own records are free on every plan.") : `Only people listed on ${horse.name} can add them.`}</>}>
        {!isMine && horse.source === "registry" && <p className="text-[14.5px] text-muted">Is this your horse? Add it to your horses first.</p>}
      </EmptyState>
    );
  }
  return (
    <ul className="grid gap-2">
      {res.rows.map((r) => (
        <li key={String(r.id)} className="rounded-[14px] border border-line bg-card p-3.5">
          {r.url ? (
            <a href={String(r.url)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 font-semibold underline long-text">
              <Icon name={r.is_pdf ? "doc" : "image"} size={18} />{String(r.title ?? "File")}
            </a>
          ) : <p className="font-semibold long-text">{String(r.title ?? r.event_name ?? "Record")}</p>}
          {r.note && <p className="text-[15.5px] long-text">{String(r.note)}</p>}
          <p className="text-[15px] text-muted tabular-nums">{[r.kind, r.class_name, r.placing, r.time_text, fmtDay((r.done_on ?? r.event_date ?? r.added_at) as string | null)].filter(Boolean).join(" · ")}</p>
          {what === "files" && r.mine === true && (
            <RemoveFileButton uploadId={String(r.id)} horseRef={horse.ref} title={String(r.title ?? "this file")} horseName={horse.callName || horse.name} />
          )}
        </li>
      ))}
    </ul>
  );
}
