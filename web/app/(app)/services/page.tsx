import Link from "next/link";
import type { Metadata } from "next";
import { myServiceRequests } from "@/lib/data/services";
import { Badge, Card, Icon, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Services" };
const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const STATUS: Record<string, { label: string; tone: "warn" | "teal" | "neutral" }> = {
  open: { label: "Waiting for us", tone: "warn" }, waiting: { label: "We answered", tone: "teal" }, closed: { label: "Done", tone: "neutral" },
};

export default async function ServicesPage() {
  const reqs = await myServiceRequests();
  const services = [
    { href: "/services/entries", icon: "calendar" as const, title: "Done-for-you entries", body: "Tell us the event, horses and classes. A person on our team does the entry paperwork with you, and you pay the event yourself." },
    { href: "/services/custom", icon: "settings" as const, title: "Custom software and white-label", body: "For associations, shows, barns and businesses: HorseGPT with your name, a feature built for you, or a link to your own system." },
  ];
  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <PageHeader title="Services" sub="Help from a person on the HorseGPT team. Every request is answered within 2 business days." />
      <div className="grid gap-3 md:grid-cols-2">
        {services.map((s) => (
          <Link key={s.href} href={s.href} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink md:p-5">
            <span className="flex items-center gap-2 text-[18px] font-semibold"><Icon name={s.icon} className="text-teal" />{s.title}<Icon name="chevronRight" className="ml-auto text-muted" /></span>
            <span className="text-[15.5px] text-muted">{s.body}</span>
          </Link>
        ))}
      </div>
      <section aria-labelledby="mine-h" className="grid gap-3">
        <h2 id="mine-h">Your requests</h2>
        {reqs.state === "error" ? <LoadFailed what="your requests" href="/services" />
          : reqs.state === "missing" || reqs.rows.length === 0 ? (
            <Card tone="cream"><p>{reqs.state === "missing" ? "Requests you send will show here with our answers." : "You haven't sent a request yet."}</p></Card>
          ) : (
            <ul className="grid gap-2" aria-label="Your requests">
              {reqs.rows.map((r) => {
                const st = STATUS[r.status] ?? need(STATUS.open, "open status");
                return (
                  <li key={r.id} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3">
                    <span className="min-w-0 flex-1 font-semibold long-text">{r.subject}</span>
                    <span className="text-[14px] text-muted tabular-nums">Number {r.ticket_no} · {day(r.created_at)}</span>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </li>
                );
              })}
            </ul>
          )}
        <p className="text-[14.5px] text-muted">Answers also come by email. You can write to <a href="mailto:support@horsegpt.com">support@horsegpt.com</a> any time.</p>
      </section>
    </div>
  );
}
