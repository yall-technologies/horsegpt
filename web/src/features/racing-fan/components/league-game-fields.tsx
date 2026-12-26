"use client";
import { useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { LIVES_MAX } from "../config/limits";
import { GAMES, type LeagueGame } from "../domain/league";
import { DISCIPLINES } from "../domain/race";
import type { LeagueStart } from "../domain/league-words";

/** The parts only a league has: how it is played, its days, and which races count. */
export function LeagueGameFields({ start }: { start: LeagueStart }) {
  const [game, setGame] = useState<LeagueGame>(start.game ?? "points");
  const known = DISCIPLINES.some(([k]) => k === start.discipline);
  return (
    <>
      <Field label="How it is played" htmlFor="game" hint={GAMES[game].how}>
        <Select id="game" name="game" value={game} onChange={(e) => setGame(e.target.value as LeagueGame)} aria-describedby="game-hint">
          {Object.entries(GAMES).map(([k, g]) => <option key={k} value={k}>{g.name}</option>)}
        </Select>
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First day" htmlFor="from"><TextInput id="from" name="from" type="date" required defaultValue={start.from} /></Field>
        <Field label="Last day" htmlFor="to"><TextInput id="to" name="to" type="date" required defaultValue={start.to} /></Field>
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
