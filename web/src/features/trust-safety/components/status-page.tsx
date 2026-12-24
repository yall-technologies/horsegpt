import type { Metadata } from "next";
import { Badge } from "@core/ui";
import { Logo } from "@core/ui/logo";
import { PublicPage } from "@features/app-shell";
import { headline } from "../domain/status-words";
import { getLiveChecks } from "../services/get-live-checks";
import { getStatusBoard } from "../services/get-status-board";
import { StatusNoticeCard } from "./status-notice-card";

export const statusMetadata: Metadata = { title: "Status" };

/** Is HorseGPT working? Open to everyone, signed in or not. */
export async function StatusPage() {
  const [checks, board] = await Promise.all([getLiveChecks(), getStatusBoard()]);
  const top = headline(checks, board?.notices ?? null);
  const open = board?.notices.filter((n) => !n.fixed_at) ?? [];
  const fixed = board?.notices.filter((n) => n.fixed_at) ?? [];
  return (
    <PublicPage className="mx-auto grid max-w-3xl gap-6 px-4 py-8">
      <Logo />
      <div>
        <h1>Is HorseGPT working?</h1>
        <p role="status" className={`mt-3 rounded-[12px] border px-4 py-3 text-[17px] font-semibold ${top.ok ? "border-ok-line bg-ok-soft text-ok" : "border-line bg-side"}`}>{top.words}</p>
      </div>
      <section aria-labelledby="checks-h" className="grid gap-2">
        <h2 id="checks-h">Checked just now</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.name} className="flex items-center justify-between rounded-[12px] border border-line bg-card px-4 py-3">
              <span>{c.name}</span><Badge tone={c.ok ? "ok" : "danger"}>{c.ok ? "Working" : "Not answering"}</Badge>
            </li>
          ))}
        </ul>
      </section>
      {open.length > 0 && <section aria-labelledby="open-h" className="grid gap-3"><h2 id="open-h">Happening now</h2>{open.map((n) => <StatusNoticeCard key={n.id} notice={n} />)}</section>}
      {board && (
        <section aria-labelledby="past-h" className="grid gap-3">
          <h2 id="past-h">Fixed in the last {board.days} days</h2>
          {fixed.length === 0 ? <p className="text-muted">Nothing has been posted.</p> : fixed.map((n) => <StatusNoticeCard key={n.id} notice={n} />)}
        </section>
      )}
      <p>Something wrong that isn&rsquo;t here? Email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>
    </PublicPage>
  );
}
