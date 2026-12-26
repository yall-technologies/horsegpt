"use client";
import { useState } from "react";
import { Button } from "@core/ui";
import { savePath } from "../actions/together";
import { QuickForm } from "./quick-form";

const TITLE_MAX = 120;
const ABOUT_MAX = 600;
const ABOUT_ROWS = 3;

export type PathFields = { id: string; title: string; about: string; shared: boolean; courses: string[] };

export function PathForm({ path, courses }: { path?: PathFields; courses: { id: string; title: string }[] }) {
  const [picked, setPicked] = useState<string[]>(path?.courses ?? []);
  const title = (id: string) => courses.find((c) => c.id === id)?.title ?? "Course";
  const toggle = (id: string, on: boolean) => setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)));
  const move = (from: number, step: number) => setPicked((p) => {
    const next = [...p];
    const [one] = next.splice(from, 1);
    if (one) next.splice(from + step, 0, one);
    return next;
  });
  return (
    <QuickForm action={savePath} hidden={path ? { id: path.id } : {}} label="Save path" keep>
      <div className="field"><label htmlFor="path-title">Name</label>
        <input id="path-title" name="title" className="input" required minLength={2} maxLength={TITLE_MAX} defaultValue={path?.title} /></div>
      <div className="field"><label htmlFor="path-about">What it&rsquo;s for (optional)</label>
        <textarea id="path-about" name="about" rows={ABOUT_ROWS} maxLength={ABOUT_MAX} className="input resize-y py-3" defaultValue={path?.about} /></div>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="shared" value="1" defaultChecked={path?.shared ?? true} className="h-5 w-5" />Share this path with other members
      </label>
      <fieldset className="grid gap-1">
        <legend className="mb-1 font-semibold">Pick at least 2 courses</legend>
        <div className="grid max-h-80 gap-1 overflow-y-auto rounded-[12px] border border-line p-3">
          {courses.map((c) => (
            <label key={c.id} className="flex min-h-11 items-center gap-3 long-text">
              <input type="checkbox" checked={picked.includes(c.id)} onChange={(e) => toggle(c.id, e.target.checked)} className="h-5 w-5 shrink-0" />{c.title}
            </label>
          ))}
        </div>
      </fieldset>
      {picked.length > 0 && (
        <div className="grid gap-2">
          <p className="font-semibold">Order</p>
          <ol className="grid gap-2">
            {picked.map((id, i) => (
              <li key={id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line p-3">
                <input type="hidden" name="courses" value={id} />
                <span className="min-w-0 flex-1 basis-40 long-text">{i + 1}. {title(id)}</span>
                <Button size="sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${title(id)} up`}>Up</Button>
                <Button size="sm" disabled={i === picked.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${title(id)} down`}>Down</Button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </QuickForm>
  );
}
