import { cx } from "@core/ui/cx";

export type Source = { id: number; label: string; href: string };

export function sourceDomain(href: string) {
  if (href.startsWith("/")) return "HorseGPT";
  try { return new URL(href).hostname.replace(/^www\./, ""); } catch { return ""; }
}

const isOutside = (href: string) => /^https?:\/\//.test(href);

// Numbered citation chip placed right after a fact (Perplexity style). Opens the source.
export function SourceChip({ source, className }: { source: Source; className?: string }) {
  return (
    <a href={source.href} target={isOutside(source.href) ? "_blank" : undefined} rel={isOutside(source.href) ? "noopener noreferrer" : undefined}
      aria-label={`Source ${source.id}: ${source.label}`} title={source.label}
      className={cx("mx-0.5 inline-grid h-[22px] min-w-[22px] place-items-center rounded-[11px] bg-soft px-1.5 align-[2px] text-[12.5px] font-semibold leading-none text-teal-dark no-underline tabular-nums hover:bg-line hover:text-teal-dark", className)}>
      {source.id}
    </a>
  );
}

// The numbered list of sources under an answer.
export function SourceList({ sources, label = "Sources" }: { sources: Source[]; label?: string }) {
  if (sources.length === 0) return null;
  return (
    <div className="mt-2 border-t border-line pt-3">
      <h3 className="sr-only">{label}</h3>
      <ol className="grid gap-0.5">
        {sources.map((s) => (
          <li key={s.id}>
            <a href={s.href} target={isOutside(s.href) ? "_blank" : undefined} rel={isOutside(s.href) ? "noopener noreferrer" : undefined}
              className="flex min-h-11 items-center gap-3 rounded-[10px] px-1.5 py-2 text-[15px] text-ink no-underline hover:bg-side hover:text-ink">
              <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-soft text-[12.5px] font-semibold text-teal-dark tabular-nums">{s.id}</span>
              <span className="min-w-0 flex-1 long-text">{s.label}</span>
              <span className="ml-auto hidden shrink-0 text-[14px] text-muted md:inline">{sourceDomain(s.href)}</span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
