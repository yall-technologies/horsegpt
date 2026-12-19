import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { eventsDay } from "../data/event-day-read";
import { programByArena } from "../domain/arena-day";
import { ArenaCard } from "../components/arena-card";
import { AutoRefresh } from "../components/auto-refresh";
import { Frame } from "../components/frame";
import { param } from "../components/format";

export const arenaStatusMetadata: Metadata = { title: "Arena status" };
const UUID = /^[0-9a-f-]{36}$/i;

// W35 (R21): where each arena is in the program, the producer's on-time or running-late status, streams and the
// announcer, and the newest updates; refreshes while open.
export async function ArenaStatusPage({ params }: { params: Promise<{ event: string }> }) {
  const eventId = param((await params).event);
  const rules = await resultsRules();
  const off = !rules.on("results_arena_status");
  const ev = off || !UUID.test(eventId) ? null : await eventsDay([eventId], rules.setting("results_event_updates_rows") ?? 0);
  const e = ev?.events[0] ?? null;
  return (
    <Frame title={e ? `${e.name}: arenas` : "Arena status"} tab="today" off={off} sub="Now, on deck and next in every arena.">
      <AutoRefresh seconds={rules.setting("results_live_refresh_seconds") ?? 0} />
      {!e ? <EmptyState icon="flag" title="No event here" body="This link doesn't point to an event you can see." /> : (
        <>
          <ArenaCard event={e} arenas={programByArena(ev!.program, new Date().toISOString(), rules.setting("results_program_next") ?? 0)} streams={ev!.streams} updates={ev!.updates} />
          <Link href={`/results/live/${e.id}`} className="inline-flex min-h-12 items-center font-semibold underline">Live board</Link>
        </>
      )}
    </Frame>
  );
}
