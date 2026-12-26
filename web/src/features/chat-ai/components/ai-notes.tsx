import { getT } from "@core/i18n/server";
import { ErrorState } from "@core/ui/error-state";
import { myAiNotes } from "../services/my-ai-notes";
import { AiMemorySwitch } from "./ai-memory-switch";
import { AiNoteRow } from "./ai-note-row";
import { NewAiNote } from "./new-ai-note";

// What the member asked the AI to keep in mind: add, change, take back, or switch the whole thing off.
export async function AiNotes() {
  const [t, { notes, on, allowed }] = await Promise.all([getT(), myAiNotes()]);
  if (!allowed || notes.state === "missing") return null;
  return (
    <section id="memory" aria-labelledby="h-memory" className="grid scroll-mt-20 gap-3">
      <h2 id="h-memory">{t("memory.title")}</h2>
      <p className="text-[15px] text-muted">{t("memory.sub")}</p>
      {notes.state === "error" ? <ErrorState title={t("memory.loadFail")} body={t("memory.loadFailBody")} /> : (
        <>
          <AiMemorySwitch on={on} />
          {on && <NewAiNote />}
          {notes.rows.length > 0 && (
            <ul className={`divide-y divide-line rounded-[16px] border border-line bg-card ${on ? "" : "opacity-60"}`}>
              {notes.rows.map((n) => <AiNoteRow key={n.id} note={n} />)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
