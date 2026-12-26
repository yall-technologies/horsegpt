"use client";
import { useActionState, useState } from "react";
import { Button, ButtonLink } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { saveLife } from "../actions/save-life";
import { TEXT } from "../config/limits";
import { LIFE, type Life, type LifeStatus } from "../domain/life-words";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

export function LifeForm({ animalId, name, life, today, quiet }: { animalId: string; name: string; life: Life; today: string; quiet: boolean }) {
  const [s, save, saving] = useActionState<StoryState, FormData>(saveLife, null);
  const [status, setStatus] = useState<LifeStatus>(life.status);
  return (
    <form action={save} onSubmit={keepTyped(save)} className="grid gap-3 p-4 pt-1 sm:grid-cols-2">
      <input type="hidden" name="animal" value={animalId} />
      <div className="field"><label htmlFor="life-status">{name} is</label>
        <select id="life-status" name="status" value={status} onChange={(e) => setStatus(LIFE.find(([k]) => k === e.target.value)?.[0] ?? "active")} className="input min-h-12">
          {LIFE.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      {status !== "active" && <div className="field"><label htmlFor="life-since">{status === "died" ? "Date" : "Retired on"} <span className="font-normal text-muted">if you know it</span></label>
        <input id="life-since" name="since" type="date" max={today} defaultValue={life.since ?? ""} className="input min-h-12" /></div>}
      <div className="field sm:col-span-2"><label htmlFor="life-about">About {name}</label>
        <textarea id="life-about" name="about" rows={4} maxLength={TEXT.story} defaultValue={life.about ?? ""} className="input" /></div>
      {status === "died"
        ? <div className="field sm:col-span-2"><label htmlFor="life-tribute">In memory</label><textarea id="life-tribute" name="tribute" rows={4} maxLength={TEXT.story} defaultValue={life.tribute ?? ""} className="input" /></div>
        : <input type="hidden" name="tribute" value={life.tribute ?? ""} />}
      {quiet && status === "died" && life.status !== "died" && <p className="hint sm:col-span-2">Its calendar reminders stop when you save. If you change this back, they start again.</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        <ButtonLink href={`/chat?q=${encodeURIComponent(`Write a short, true "about" paragraph for my horse ${name}, using only what's on its records.`)}`} variant="secondary" icon="sparkles">Ask HorseGPT to draft it</ButtonLink>
      </div>
      <div className="sm:col-span-2"><Said s={s} /></div>
    </form>
  );
}
