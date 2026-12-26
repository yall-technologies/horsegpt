"use client";
import { ActionForm } from "@/components/community/action-form";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { startLeague } from "../actions/start-league";
import { ABOUT_MAX, HORSE_MAX, NAME_MAX, TRACK_MAX } from "../config/limits";
import type { LeagueGame } from "../domain/league";
import { KINDS, type Kind } from "../domain/league-words";
import { LeagueGameFields } from "./league-game-fields";

export type LeagueStart = { name?: string; about?: string; open?: boolean; game?: LeagueGame; from?: string; to?: string; lives?: number; track?: string; discipline?: string; last?: string };

export function StartLeagueForm({ kind, start }: { kind: Kind; start: LeagueStart }) {
  return (
    <ActionForm action={startLeague} submit={`Start the ${KINDS[kind].toLowerCase()}`} hidden={{ kind, ...(start.last ? { last: start.last } : {}) }}>
      <Field label="Name" htmlFor="name"><TextInput id="name" name="name" maxLength={NAME_MAX} required defaultValue={start.name} /></Field>
      <Field label="About (you can skip this)" htmlFor="about"><TextArea id="about" name="about" maxLength={ABOUT_MAX} defaultValue={start.about} /></Field>
      {kind === "league" && <LeagueGameFields start={start} />}
      {kind === "watch" && <Field label="Day you will watch" htmlFor="from"><TextInput id="from" name="from" type="date" required defaultValue={start.from} /></Field>}
      {kind !== "club" && (
        <Field label="Track or show (you can skip this)" htmlFor="track"><TextInput id="track" name="track" maxLength={TRACK_MAX} defaultValue={start.track} placeholder="Sample Downs" /></Field>
      )}
      {kind === "club" && (
        <>
          <Field label="The club is for a" htmlFor="fan_kind">
            <Select id="fan_kind" name="fan_kind" defaultValue="horse"><option value="horse">Horse</option><option value="rider">Rider or jockey</option></Select>
          </Field>
          <Field label="Name of the horse or rider" htmlFor="fan_name"><TextInput id="fan_name" name="fan_name" maxLength={HORSE_MAX} required placeholder="Sample Dancer" /></Field>
        </>
      )}
      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" name="open" value="1" defaultChecked={start.open} className="h-6 w-6 shrink-0 accent-teal" />
        <span>Anyone on HorseGPT can find it and join</span>
      </label>
      <p className="text-[15px] text-muted">Points only: no money and no prize.</p>
    </ActionForm>
  );
}
