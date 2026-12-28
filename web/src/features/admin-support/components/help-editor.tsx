"use client";
import { useState } from "react";
import { BODY_MAX, FIND_MAX, HELP_GROUPS, PATH_MAX, SORT_MAX, SORT_START, TITLE_MAX, TITLE_MIN } from "../domain/help-article";
import type { HelpAdminRow } from "../server/help-articles";
import { helpSaveAction } from "../services/help-save-action";
import { HelpBody } from "./help-body";
import { ReasonForm } from "./reason-form";

// One article: the fields, and what it will look like while you type.
export function HelpEditor({ article }: { article?: HelpAdminRow }) {
  const [title, setTitle] = useState(article?.title ?? "");
  const [body, setBody] = useState(article?.body ?? "");
  return (
    <ReasonForm action={helpSaveAction} hidden={{ id: article?.id ?? "", slug: article?.slug ?? "" }}
      buttons={[{ value: "save", label: "Save article", variant: "primary" }]}>
      <div className="field">
        <label htmlFor="help-title">Title</label>
        <input id="help-title" name="title" className="input" required minLength={TITLE_MIN} maxLength={TITLE_MAX} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="help-area">Group</label>
        <select id="help-area" name="area" className="input" required defaultValue={article?.area ?? HELP_GROUPS[0][0]}>
          {HELP_GROUPS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="help-body">Words</label>
        <textarea id="help-body" name="body" className="input" rows={10} required maxLength={BODY_MAX} value={body} onChange={(e) => setBody(e.target.value)} aria-describedby="help-body-hint" />
        <span id="help-body-hint" className="hint">A blank line starts a new paragraph. Start a line with &quot;- &quot; for a list. **word** is bold. [words](/help) is a link.</span>
      </div>
      {/* A tapped link here would throw away what was typed. */}
      <section aria-label="Preview" className="grid gap-2 rounded-[14px] border border-line bg-side p-4 [&_a]:pointer-events-none">
        <p className="text-[14px] font-semibold text-muted">Preview</p>
        <p className="long-text text-[17px] font-semibold">{title || "No title yet"}</p>
        {body.trim() ? <HelpBody body={body} /> : <p className="text-muted">Nothing written yet.</p>}
      </section>
      <div className="field">
        <label htmlFor="help-find">Words people search for (optional)</label>
        <input id="help-find" name="search_words" className="input" maxLength={FIND_MAX} defaultValue={article?.search_words ?? ""} aria-describedby="help-find-hint" />
        <span id="help-find-hint" className="hint">Other words for the same thing, with spaces between. The help search and the AI chat use them to find this article.</span>
      </div>
      <div className="field">
        <label htmlFor="help-screen">Screen it is about (optional)</label>
        <input id="help-screen" name="screen_path" className="input" maxLength={PATH_MAX} defaultValue={article?.screen_path ?? ""} placeholder="/horses" autoCapitalize="none" />
      </div>
      <div className="field">
        <label htmlFor="help-sort">Order (low numbers come first)</label>
        <input id="help-sort" name="sort" className="input" type="number" inputMode="numeric" min={0} max={SORT_MAX} required defaultValue={article?.sort ?? SORT_START} />
      </div>
      <label className="flex min-h-11 items-center gap-3 font-semibold">
        <input type="checkbox" name="published" className="h-6 w-6" defaultChecked={article?.published ?? false} />
        Show on the help page
      </label>
    </ReasonForm>
  );
}
