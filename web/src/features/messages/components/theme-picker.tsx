import { buttonClass } from "@core/ui";
import { everywhereAction } from "../actions/everywhere-action";
import { everywhereReads } from "../services/everywhere-reads";
import { ThemePhotoButton } from "./theme-photo-button";

// Chat info: pick the chat's background from Admin's Quiet Barn list, plain, or a photo of my own. Everyone in the
// chat sees the same one, and anyone in it can change it.
export async function ThemePicker({ threadId }: { threadId: string }) {
  const { themes, theme } = await everywhereReads({ themes: true, theme: threadId });
  if (themes.length === 0) return null;
  const current = theme?.photo ? "" : theme?.key ?? "plain";
  return (
    <section className="grid gap-2" aria-label="Background">
      <h2 className="text-[18px]">Background</h2>
      <p className="text-[14.5px] text-muted">Everyone in this chat sees the background you pick.</p>
      <form action={everywhereAction} className="grid gap-2">
        <input type="hidden" name="tool" value="theme" /><input type="hidden" name="thread" value={threadId} />
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Pick a background</legend>
          {themes.map((t) => (
            <label key={t.key} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border border-line bg-card px-3 has-[:checked]:border-teal">
              <input type="radio" name="key" value={t.key === "plain" ? "" : t.key} defaultChecked={current === t.key} className="h-6 w-6" />
              <span aria-hidden className="h-6 w-6 rounded-full border border-line" style={{ backgroundColor: t.color }} />{t.label}
            </label>
          ))}
        </fieldset>
        <button type="submit" className={buttonClass("secondary", "md", "min-h-12 justify-self-start")}>Save background</button>
      </form>
      <ThemePhotoButton threadId={threadId} />
    </section>
  );
}
