"use client";
import { useId, useState } from "react";
import { exerciseAdoptAction } from "../../actions/exercise-adopt";
import { exerciseRemoveAction } from "../../actions/exercise-remove";
import { groupExercises, videoHref, type ExerciseView, type Group } from "../../domain/exercises";
import { OneButton } from "../plans/one-button";

export type ExerciseCard = ExerciseView & { mine: boolean; detail: { how?: string } };

function Item({ e, shared }: { e: ExerciseCard; shared?: boolean }) {
  const video = videoHref(e.detail.video);
  return (
    <li className="grid gap-1 border-t border-line pt-2 first:border-0 first:pt-0">
      <p className="font-semibold long-text">{e.label}{e.detail.minutes ? <span className="font-normal text-muted"> · {e.detail.minutes} min</span> : null}{e.mine && <span className="font-normal text-muted"> · Yours</span>}</p>
      {e.detail.how && <p className="whitespace-pre-wrap text-[15px] text-muted long-text">{e.detail.how}</p>}
      {video && <a href={video} className="inline-flex min-h-12 items-center justify-self-start font-semibold" {...(video.startsWith("https:") && { target: "_blank", rel: "noopener noreferrer nofollow" })}>Watch the lesson<span className="sr-only">: {e.label}</span></a>}
      {e.mine && <OneButton action={exerciseRemoveAction} id={e.id} label="Remove" confirm="Tap again to remove" />}
      {shared && <OneButton action={exerciseAdoptAction} id={e.id} label="Add to mine" about={e.label} />}
    </li>
  );
}

function Groups({ rows, groups, search, shared, label }: { rows: ExerciseCard[]; groups: Group[]; search: string; shared?: boolean; label: string }) {
  return (
    <div className="grid gap-3 md:grid-cols-2" role="group" aria-label={label}>
      {groupExercises(rows, groups, search).map((g) => (
        // Searching opens every group that has a match.
        <details key={`${g.key}-${Boolean(search)}`} open={Boolean(search)} className="content-start rounded-[14px] border border-line bg-card p-3">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">{g.label} ({g.rows.length})</summary>
          <ul className="mt-2 grid gap-2">{g.rows.map((e) => <Item key={e.id} e={e} shared={shared} />)}</ul>
        </details>
      ))}
    </div>
  );
}

/** Built-in and own exercises by group, then the ones other members share, with one search over both. */
export function ExerciseList({ own, shared, groups }: { own: ExerciseCard[]; shared: ExerciseCard[]; groups: Group[] }) {
  const id = useId();
  const [search, setSearch] = useState("");
  const found = groupExercises([...own, ...shared], groups, search).reduce((n, g) => n + g.rows.length, 0);
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <label htmlFor={id} className="font-semibold">Search exercises</label>
        <input id={id} type="search" value={search} maxLength={60} onChange={(e) => setSearch(e.target.value)} className="input min-h-12" autoComplete="off" />
        <p aria-live="polite" className="text-[15px] text-muted">{search ? found ? `${found} found` : "No exercise matches that. Try another word, or add your own." : ""}</p>
      </div>
      <Groups rows={own} groups={groups} search={search} label="Exercises" />
      {shared.length > 0 && (
        <section aria-labelledby="others-h" className="grid gap-3">
          <h2 id="others-h">Shared by other riders</h2>
          <Groups rows={shared} groups={groups} search={search} shared label="Shared exercises" />
        </section>
      )}
    </div>
  );
}
