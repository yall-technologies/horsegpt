"use client";
import { useState } from "react";
import { ENTRY_STATUS, entryCode } from "@/lib/producer-core";
import type { Entry, Klass } from "@/lib/data/producer";
import { useOnHydrated } from "@core/ui/use-on-hydrated";
import { EmptyState } from "@core/ui/empty-state";
import { Field, Select, TextInput } from "@/components/care/fields";
import { findEntries, type Find } from "../domain/day-filter";
import { DayEntryRow } from "./day-entry-row";

const ALL: Find = { q: "", classId: "", status: "" };

/** Every entry by class, with one search box. What was searched is kept for when the office comes back. */
export function DayEntriesList({ eventId, classes, entries, canRun, canStaff, scratchedWhy, reasons }: {
  eventId: string; classes: Pick<Klass, "id" | "name">[]; entries: Entry[]; canRun: boolean; canStaff: boolean; scratchedWhy: Record<string, string>; reasons: string[];
}) {
  const store = `hg-entries-${eventId}`;
  const [find, setFind] = useState<Find>(ALL);
  useOnHydrated(() => {
    try { setFind({ ...ALL, ...(JSON.parse(sessionStorage.getItem(store) ?? "{}") as Partial<Find>) }); } catch { /* nothing kept */ }
  });
  const change = (next: Partial<Find>) => {
    const f = { ...find, ...next };
    setFind(f);
    try { sessionStorage.setItem(store, JSON.stringify(f)); } catch { /* private mode */ }
  };
  const searching = Boolean(find.q.trim() || find.classId || find.status);
  const shown = findEntries(entries.map((e) => ({ ...e, code: entryCode(e.id) })), find);
  const groups = classes.map((c) => ({ c, rows: shown.filter((e) => e.class_id === c.id) })).filter((g) => !searching || g.rows.length);
  return (
    <div className="grid gap-4">
      <div role="search" className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <Field label="Find rider, horse, back number or code" htmlFor="en-q"><TextInput id="en-q" type="search" value={find.q} onChange={(e) => change({ q: e.target.value })} autoComplete="off" /></Field>
        <Field label="Show class" htmlFor="en-class">
          <Select id="en-class" value={find.classId} onChange={(e) => change({ classId: e.target.value })}>
            <option value="">All classes</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Show status" htmlFor="en-status">
          <Select id="en-status" value={find.status} onChange={(e) => change({ status: e.target.value })}>
            <option value="">Any status</option>
            {Object.entries(ENTRY_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </Field>
      </div>
      <p role="status" className={searching ? "text-[15.5px]" : "sr-only"}>{searching && <><span>Entries found:</span> <strong className="num">{shown.length}</strong></>}</p>
      {searching && !shown.length && <EmptyState icon="flag" title="No entry matches" body="Check the spelling, or clear the search." />}
      {groups.map(({ c, rows }) => (
        <section key={c.id} aria-labelledby={`en-${c.id}`} className="grid gap-2">
          <h2 id={`en-${c.id}`} className="text-[19px]">{c.name} <span className="text-[15px] font-normal text-muted">({rows.filter((e) => !["scratched", "cancelled"].includes(e.status)).length} entered)</span></h2>
          {!rows.length ? <p className="text-[15.5px] text-muted">No entries in this class yet.</p> : (
            <ul className="grid gap-2">
              {rows.map((e) => <DayEntryRow key={e.id} e={e} eventId={eventId} canRun={canRun} canStaff={canStaff} why={scratchedWhy[e.id]} reasons={reasons} />)}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
