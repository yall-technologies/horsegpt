import type { Metadata } from "next";
import Link from "next/link";
import { myReports, myTickets, TOPIC_LABEL } from "../server/support";
import { ButtonLink, Card, ErrorState, Icon, PageHeader, type IconName } from "@core/ui";
import { StatusBadge } from "./bits";

export const metadata: Metadata = { title: "Help and support" };
const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export async function SupportHome() {
  const [tickets, reports] = await Promise.all([myTickets(), myReports()]);
  const openReports = reports.rows.filter((r) => r.status === "open").length;
  const places: { href: string; icon: IconName; title: string; body: string }[] = [
    { href: "/help", icon: "help", title: "Help articles", body: "How invites, horses, uploads, plans and safety work." },
    { href: "/safety", icon: "shield", title: "Reports and blocks", body: openReports ? `${openReports} of your reports waiting for review.` : "See what happened to your reports, and who you blocked." },
    { href: "/support/data", icon: "lock", title: "Your data", body: "Download your data, fix something, or delete your account." },
    { href: "/support/hidden", icon: "shield", title: "Hidden by staff", body: "See anything of yours that staff hid, and ask for a second look." },
  ];
  return (
    <>
      <PageHeader title="Help and support" sub="Ask us anything. A person reads every message and answers within 2 business days."
        action={<ButtonLink href="/support/new" variant="primary" icon="chat">Contact support</ButtonLink>} />
      <div className="mb-8 grid gap-3 md:grid-cols-3">
        {places.map((p) => (
          <Link key={p.href} href={p.href} className="group grid content-start gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
            <span className="flex items-center gap-2 text-[17px] font-semibold"><Icon name={p.icon} className="text-teal" />{p.title}<Icon name="chevronRight" className="ml-auto text-muted" /></span>
            <span className="text-[15px] text-muted">{p.body}</span>
          </Link>
        ))}
      </div>
      <section aria-labelledby="mine" className="grid gap-3">
        <h2 id="mine">Your messages to support</h2>
        {tickets.state === "error" ? <ErrorState title="Your messages didn't load" body="Reload the page to try again." />
          : tickets.state === "missing" || tickets.rows.length === 0 ? (
            <Card tone="cream" className="grid gap-2">
              <p>{tickets.state === "missing" ? "Messages you send will show up here with our replies." : "You haven't contacted support yet."}</p>
              <p className="text-[15px] text-muted">You can also email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>
            </Card>
          ) : (
            <ul className="grid gap-2">
              {tickets.rows.map((t) => (
                <li key={t.id}>
                  <Link href={`/support/${t.id}`} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                    <span className="min-w-0 flex-1 font-semibold long-text">{t.subject || TOPIC_LABEL[t.topic] || "Message"}</span>
                    <span className="text-[14px] text-muted tabular-nums">{day(t.created_at)}</span>
                    <StatusBadge status={t.status === "waiting" ? "replied" : t.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </section>
    </>
  );
}
