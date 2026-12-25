import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { Badge, ErrorState, PageHeader } from "@core/ui";
import { whenText } from "@/lib/booking-core";
import { lineState, type SentLine } from "../domain/trigger-feeds";
import { listSent } from "../server/read-sent";

export const proactiveAdminMetadata: Metadata = { title: "Proactive AI" };

const SAYS = { off: "No notice goes out for this yet.", unknown: "Not known, the reading didn't load.", waiting: "Ready, but none was ever due." } as const;

function Line({ line, tz }: { line: SentLine; tz: string }) {
  const state = lineState(line);
  return (
    <li className="rounded-[12px] border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{line.label}</p>
        <Badge tone={line.built ? "ok" : "neutral"}>{line.built ? "Built" : "Not built"}</Badge>
      </div>
      <p className="mt-1 text-[14px] text-muted">{state === "sent" && line.lastAt ? `Last one: ${whenText(line.lastAt, tz)}` : state === "sent" ? null : SAYS[state]}</p>
    </li>
  );
}

export async function ProactiveAdminPage() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const [{ lines, failed }, tz] = await Promise.all([listSent(), getTz()]);
  return (
    <>
      <PageHeader title="Proactive AI" sub="What the app tells members on its own, and when each kind last went out." />
      {failed ? <ErrorState title="The list of cards didn't load" body="Reload the page to try again." /> : null}
      <ul className="grid gap-2">{lines.map((l) => <Line key={l.key} line={l} tz={tz} />)}</ul>
    </>
  );
}
