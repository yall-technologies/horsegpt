"use client";
import { useState } from "react";
import type { Line, Proposal } from "../../domain/extract-core";
import { Icon, type IconName } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { LIST } from "../../config/limits";

function Group({ icon, title, count, lines }: { icon: IconName; title: string; count?: string; lines: Line[] }) {
  if (!lines.length) return null;
  return (
    <section className="border-t border-line pt-3">
      <h3 className="flex items-center gap-2 text-[16px]">
        <Icon name={icon} size={18} className="text-muted" />{title}
        {count && <span className="rounded-[8px] bg-gold-soft px-2 py-0.5 text-[13px] font-bold text-gold-ink">{count}</span>}
      </h3>
      <ul className="mt-1.5 divide-y divide-line">
        {lines.map((l) => (
          <li key={l.strong + l.rest} className="py-2 text-[15.5px] leading-snug long-text">
            <span className="text-ink">{l.strong}</span> <span className="text-muted">{l.rest}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function addsHeadline(p: Proposal) {
  return `${p.counts.creates} new ${p.counts.creates === 1 ? "page" : "pages"}, ${p.counts.links} linked`;
}

// "What this adds": every page it will create, every link, every duplicate it avoided, and the files.
export function AddsPanel({ proposal, footer }: { proposal: Proposal; footer?: React.ReactNode }) {
  const a = proposal.adds;
  return (
    <div className="grid grid-cols-1 gap-3">
      <div>
        <h2 className="text-[19px]">What this adds</h2>
        <p className="mt-1 text-[15px] text-muted">Nothing is saved until you finish. Every fact keeps its source.</p>
      </div>
      <Group icon="plus" title="Creates" count={`${proposal.counts.creates} ${proposal.counts.creates === 1 ? "page" : "pages"}`} lines={a.creates} />
      <Group icon="link" title="Links to what's here" count={`${proposal.counts.links} ${proposal.counts.links === 1 ? "page" : "pages"}`} lines={a.links} />
      <Group icon="check" title="Duplicates avoided" lines={a.duplicates} />
      <Group icon="doc" title="Files" lines={a.files} />
      {footer}
    </div>
  );
}

// Phone: the same list folded into a cream bar under the top bar.
export function AddsBar({ proposal }: { proposal: Proposal }) {
  const [open, setOpen] = useState(false);
  const first = [...proposal.adds.creates, ...proposal.adds.links].slice(0, LIST.previewNames).map((l) => l.strong).join(", ");
  return (
    <div className="border-b border-line bg-side lg:hidden">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="flex min-h-[64px] w-full items-center gap-3 px-4 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block font-bold">What this adds · {addsHeadline(proposal)}</span>
          <span className="block truncate text-[15px] text-muted">{first}</span>
        </span>
        <Icon name="chevronDown" size={22} className={cx("text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="max-h-[55dvh] overflow-y-auto px-4 pb-4"><AddsPanel proposal={proposal} /></div>}
    </div>
  );
}
