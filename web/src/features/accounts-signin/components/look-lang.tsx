"use client";
import { useActionState, useRef, useState, useSyncExternalStore } from "react";
import { savePrefs, type PrefsState } from "@core/i18n/actions";
import { LANGS, LOOKS, type Lang, type Look } from "@core/i18n";
import { useT } from "@core/i18n/client";
import { cx } from "@core/ui/cx";

const pill = "relative inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-[10px] px-3 text-center text-[15px] font-semibold " +
  "has-[:checked]:bg-teal has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-teal has-[:focus-visible]:outline-offset-2";

const noop = () => () => {};
// Show the new look at once; the save keeps it for next time.
function applyLook(v: Look) { document.documentElement.dataset.look = v; }

// Light / Dark / Match my phone, and English / Español. Saves as soon as a choice is tapped
// (a Save button shows only when the page runs without JavaScript).
export function LookLangForm({ look, lang }: { look: Look; lang: Lang }) {
  const t = useT();
  const [state, action, pending] = useActionState<PrefsState, FormData>(savePrefs, {});
  const form = useRef<HTMLFormElement>(null);
  const js = useSyncExternalStore(noop, () => true, () => false);
  const [curLook, setLook] = useState(look);
  const [curLang, setLang] = useState(lang);

  function pickLook(v: Look) {
    setLook(v);
    applyLook(v);
    form.current?.requestSubmit();
  }

  return (
    <form ref={form} action={action} className="grid gap-4" aria-busy={pending || undefined}>
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-semibold">{t("prefs.look")}</legend>
        <div className="flex flex-wrap gap-1 rounded-[12px] border border-line bg-card p-1">
          {LOOKS.map((v) => (
            <label key={v} className={cx(pill, "text-ink hover:bg-soft has-[:checked]:hover:bg-teal")}>
              <input type="radio" name="look" value={v} checked={v === curLook} className="sr-only" onChange={() => pickLook(v)} />
              {t(v === "light" ? "prefs.light" : v === "dark" ? "prefs.dark" : "prefs.system")}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-semibold">{t("prefs.language")}</legend>
        <div className="flex flex-wrap gap-1 rounded-[12px] border border-line bg-card p-1">
          {LANGS.map((l) => (
            <label key={l.code} lang={l.code} data-no-translate className={cx(pill, "text-ink hover:bg-soft has-[:checked]:hover:bg-teal")}>
              <input type="radio" name="lang" value={l.code} checked={l.code === curLang} className="sr-only"
                onChange={() => { setLang(l.code); form.current?.requestSubmit(); }} />
              {l.name}
            </label>
          ))}
        </div>
        <p className="text-[14px] text-muted">{t("prefs.hint")}</p>
      </fieldset>
      {!js && <button className="btn btn-primary justify-self-start">{t("prefs.save")}</button>}
      <div aria-live="polite" className="min-h-6">
        {state.saved && !pending && <p role="status" className="font-semibold text-ok">{t("prefs.saved")}</p>}
        {state.error && !pending && <p role="alert" className="text-error">{state.error}</p>}
      </div>
    </form>
  );
}
