"use client";
import { useState } from "react";
import { EmptyState } from "@core/ui/empty-state";
import type { StopItem, SortItem } from "../domain/visit-item";
import { movedIds, withChanges, type StopChange } from "../domain/stops";
import type { StopStatus, StopView } from "../domain/types";
import { deliver } from "./offline/outbox";
import { useQueue } from "./offline/use-queue";
import { StopCard } from "./stop-card";

/** The day's stops in order. A tap is kept on the phone first, so it shows even with no signal. */
export function DayStops({ stops, page, day, member }: { stops: StopView[]; page: string; day: string; member: string }) {
  const { items } = useQueue(member), [said, setSaid] = useState("");
  const changes = items.flatMap((i): StopChange[] => (i.kind === "stop" ? [{ stop: i.stop, status: i.status }] : i.kind === "sort" && i.day === day && i.page === page ? [{ order: i.ids }] : []));
  const shown = withChanges(stops, changes), ids = shown.map((s) => s.id);
  const send = async (item: StopItem | SortItem) => { setSaid((await deliver(member, item)).message); };
  const mark = (stop: StopView, status: StopStatus | "gone", verb: string) => void send({ kind: "stop", id: `stop:${stop.id}`, at: new Date().toISOString(), label: `${verb}: ${stop.names}`, stop: stop.id, status });
  const move = (at: number, by: -1 | 1) => void send({ kind: "sort", id: `sort:${page}:${day}`, at: new Date().toISOString(), label: "New order for the day", page, day, ids: movedIds(ids, at, by) });
  return (
    <div className="grid gap-3">
      <p role="status" className="font-semibold empty:hidden">{said}</p>
      {shown.length === 0 ? <EmptyState icon="calendar" title="No stops this day" body="Add a stop below, or add a due horse to this day." />
        : <ol className="grid gap-3">{shown.map((s, at) => <li key={s.id}><StopCard stop={s} page={page} day={day} mark={mark} up={at > 0 ? () => move(at, -1) : undefined} down={at < shown.length - 1 ? () => move(at, 1) : undefined} /></li>)}</ol>}
    </div>
  );
}
