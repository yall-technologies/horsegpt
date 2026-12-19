"use client";
import { useState } from "react";
import { HELP_LABEL, HELP_MODES, type HelpMode } from "../domain/ai-chat";
import { languageName } from "../domain/translation";
import { helpWriteAction } from "../actions/help-write-action";

// "Help me write" in the send box: Fix, Shorten, Friendlier or Translate the words in the box. The new words replace
// the box's text for the member to edit before Send; nothing is sent.
export function HelpWrite({ threadId, languages }: { threadId: string; languages: string[] }) {
  const [busy, setBusy] = useState<HelpMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState(languages[0] ?? "");
  async function go(el: HTMLElement, mode: HelpMode) {
    const box = el.closest("form")?.querySelector<HTMLTextAreaElement>("textarea[name=body]");
    if (!box || busy) return;
    setBusy(mode); setError(null);
    const r = await helpWriteAction(threadId, box.value, mode, mode === "translate" ? lang : null);
    setBusy(null);
    if (r.text) { box.value = r.text; box.focus(); } else setError(r.error ?? "Try again.");
  }
  return (
    <details className="text-[14.5px]">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">Help me write</summary>
      <div className="flex flex-wrap items-center gap-2 pt-1" role="group" aria-label="Help me write">
        {HELP_MODES.filter((m) => m !== "translate" || languages.length > 0).map((m) => (
          <button key={m} type="button" disabled={busy !== null} onClick={(e) => go(e.currentTarget, m)} className="btn btn-secondary min-h-11">
            {busy === m ? "Working…" : HELP_LABEL[m]}
          </button>
        ))}
        {languages.length > 0 && (
          <label className="flex items-center gap-1">into
            <select value={lang} onChange={(e) => setLang(e.target.value)} className="input min-h-11 w-auto">
              {languages.map((l) => <option key={l} value={l}>{languageName(l)}</option>)}
            </select></label>
        )}
      </div>
      {error && <p role="alert" className="pt-1">{error}</p>}
    </details>
  );
}
