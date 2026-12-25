import Link from "next/link";
import { maybeSame } from "@/lib/data/entities";
import { entityHref } from "@/lib/entity-core";
import { matchPercent } from "@/lib/same-horse-core";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import { RunCountText } from "@/components/entities/run-count";
import { usd } from "@/components/results/format";
import { Section } from "@/components/entities/bits";

// Other pages that may be the same person or horse but aren't proven to be. Proven ones are already joined (components/entities/other-names.tsx).
export async function MaybeSameSection({ kind, slug }: { kind: "person" | "horse"; slug: string }) {
  const r = await maybeSame(kind, slug);
  if (r.state !== "ok" || !r.rows.length) return null;
  const what = kind === "person" ? "person" : "horse";
  return (
    <Section id="same-h" title={`Possibly the same ${what}`}>
      <p className="text-[15px] text-muted">These pages have a very similar name. They stay separate because we can&apos;t prove it yet; their results and money are not added together.{kind === "horse" && <> If you ride one of them, answer under <Link href="/needs-you">Invites and requests</Link>.</>}</p>
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
        {r.rows.map((m) => (
          <li key={m.slug}>
            <Link href={entityHref(kind, m.slug)} className="flex min-h-14 items-center gap-3 px-4 py-2.5 text-ink no-underline hover:bg-side md:px-5">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2"><span className="font-semibold underline long-text">{m.name}</span>{m.status === "same" ? <Badge tone="ok">Checked: same {what}</Badge> : <Badge tone="warn">Suggested, {matchPercent(m.score)} match</Badge>}</span>
                <span className="block text-[14.5px] text-muted">{m.reason}</span>
              </span>
              <span className="shrink-0 text-right text-[14.5px] text-muted num">{m.money ? <strong className="block text-ink">{usd(m.money)}</strong> : null}{m.results ? <RunCountText results={m.results} both={m.both} /> : null}</span>
              <Icon name="chevronRight" size={18} className="text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
