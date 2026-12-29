"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { Field, Select, TextInput } from "@/components/care/fields";
import { LIVES_MAX } from "../config/limits";
import { GAMES, type LeagueGame } from "../domain/league";
import { DISCIPLINES } from "../domain/race";
import type { LeagueStart, ReadyDates } from "../domain/league-words";

/** The parts only a league has: how it is played, its days, and which races count. Last one standing goes by best picks, so it's offered only while those are on. */
export function LeagueGameFields({ start, ready, best }: { start: LeagueStart; ready: ReadyDates[]; best: boolean }) {
  const [game, setGame] = useState<LeagueGame>(start.game && (best || start.game !== "last_standing") ? start.game : "points");
  const [days, setDays] = useState({ from: start.from ?? "", to: start.to ?? "" });
  const known = DISCIPLINES.some(([k]) => k === start.discipline);
  return (
    <>
      <Field label="How it is played" htmlFor="game" hint={GAMES[game].how}>
        <Select id="game" name="game" value={game} onChange={(e) => setGame(e.target.value as LeagueGame)} aria-describedby="game-hint">
          {Object.entries(GAMES).filter(([k]) => best || k !== "last_standing").map(([k, g]) => <option key={k} value={k}>{g.name}</option>)}
        </Select>
      </Field>
      <div role="group" aria-label="Ready-made dates" className="flex flex-wrap gap-2">
        {ready.map((p) => {
          const on = days.from === p.from && days.to === p.to;
          return (
            <Button key={p.label} size="sm" aria-pressed={on} className={on ? "border-ink! bg-soft!" : undefined} onClick={() => setDays({ from: p.from, to: p.to })}>{p.label}</Button>
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First day" htmlFor="from"><TextInput id="from" name="from" type="date" required value={days.from} onChange={(e) => setDays((d) => ({ ...d, from: e.target.value }))} /></Field>
        <Field label="Last day" htmlFor="to"><TextInput id="to" name="to" type="date" required value={days.to} onChange={(e) => setDays((d) => ({ ...d, to: e.target.value }))} /></Field>
      </div>
      {game === "last_standing" && (
        <Field label="Lives" htmlFor="lives"><TextInput id="lives" name="lives" type="number" inputMode="numeric" min={1} max={LIVES_MAX} required defaultValue={start.lives ?? 1} /></Field>
      )}
      <Field label="Sport" htmlFor="discipline">
        <Select id="discipline" name="discipline" defaultValue={start.discipline ?? ""}>
          <option value="">Any sport</option>
          {DISCIPLINES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          {start.discipline && !known && <option value={start.discipline}>{start.discipline}</option>}
        </Select>
      </Field>
    </>
  );
}
