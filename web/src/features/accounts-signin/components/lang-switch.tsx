import { setLangCookie } from "@core/i18n/actions";
import { LANGS, type Lang } from "@core/i18n";

// For signed-out pages: "English · Español". Works without JavaScript (a plain form per language).
export function LangSwitch({ lang }: { lang: Lang }) {
  return (
    <form action={setLangCookie} className="flex flex-wrap items-center gap-1 text-[15px]" aria-label="Language / Idioma">
      {LANGS.map((l) => (
        <button key={l.code} name="lang" value={l.code} lang={l.code} aria-pressed={l.code === lang}
          className="min-h-11 rounded-[10px] px-3 font-semibold text-muted underline-offset-4 hover:bg-soft aria-pressed:text-ink aria-pressed:underline">
          {l.name}
        </button>
      ))}
    </form>
  );
}
