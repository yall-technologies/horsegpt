import Link from "next/link";
import { ErrorState } from "@core/ui";
import { watchAmount, watchWords } from "../domain/evening-report";
import { unseenAlerts, watchNow } from "../server/watch";
import { NotOnYet, Section } from "./bits";

const ROW = "flex min-h-14 items-center justify-between gap-3 rounded-[16px] border border-line bg-card px-4 py-3 font-semibold text-ink no-underline hover:border-ink hover:text-ink";

// The short list for the admin home: only what is waiting.
export async function NeedsYou() {
  const [watch, alerts] = await Promise.all([watchNow(), unseenAlerts()]);
  const items = watch.rows.filter((w) => w.amount > 0).map((w) => ({
    key: w.rule_key, href: w.href, label: watchWords(w.rule_key, w.label), amount: watchAmount(w.rule_key, w.amount),
  }));
  if (alerts.n > 0) items.push({ key: "alerts", href: "/admin/alerts", label: "Alerts not seen yet", amount: alerts.n.toLocaleString("en-US") });
  return (
    <Section id="needs-you" title="Needs you">
      {watch.state === "error" ? <ErrorState title="What is waiting didn't load" body="Reload the page to try again." />
        : watch.state === "missing" ? <NotOnYet what="The watch" />
        : items.length === 0 && alerts.ok ? <p className="rounded-[16px] border border-line bg-card p-4 font-semibold">Nothing is waiting</p>
        : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {items.map((i) => (
              <li key={i.key}>
                <Link href={i.href} className={ROW}><span>{i.label}</span><span className="text-[20px] tabular-nums">{i.amount}</span></Link>
              </li>
            ))}
          </ul>
        )}
      {!alerts.ok && <p role="status" className="text-[15px] text-error">The alert count didn&rsquo;t load.</p>}
    </Section>
  );
}
