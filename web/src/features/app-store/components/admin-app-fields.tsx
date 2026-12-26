"use client";
import { useState } from "react";
import { CATEGORY_ORDER, iconNamed } from "../config/looks";
import type { AdminAppRow } from "../domain/admin-types";
import { AdminIconPicker } from "./admin-icon-picker";
import { AdminTonePicker } from "./admin-tone-picker";
import { AppIcon } from "./app-icon";

/** Name, words, kind and look, with a picture of how the app will show. */
export function AdminAppFields({ app }: { app: AdminAppRow }) {
  const [name, setName] = useState(app.name);
  const [tagline, setTagline] = useState(app.tagline);
  const [icon, setIcon] = useState(app.icon);
  const [tone, setTone] = useState(app.tone);
  const kinds = CATEGORY_ORDER.includes(app.category) ? CATEGORY_ORDER : [app.category, ...CATEGORY_ORDER];
  return (
    <>
      <div role="group" aria-label="How it will look" className="flex items-center gap-3 rounded-[16px] border border-line bg-side p-3">
        <AppIcon icon={iconNamed(icon)} tone={tone} size="big" />
        <div className="long-text min-w-0">
          <p className="font-semibold">{name}</p>
          <p className="text-[15px] text-muted">{tagline}</p>
        </div>
      </div>
      <label className="field"><span className="label">Name</span>
        <input className="input" name="name" required minLength={2} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field"><span className="label">Short line under the name</span>
        <input className="input" name="tagline" required minLength={2} maxLength={60} value={tagline} onChange={(e) => setTagline(e.target.value)} />
      </label>
      <label className="field"><span className="label">What it does</span>
        <textarea className="input" name="description" rows={4} required minLength={2} maxLength={600} defaultValue={app.description} />
      </label>
      <label className="field"><span className="label">Kind</span>
        <select className="input" name="category" defaultValue={app.category}>
          {kinds.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      <AdminIconPicker value={icon} onPick={setIcon} />
      <AdminTonePicker value={tone} onPick={setTone} />
    </>
  );
}
