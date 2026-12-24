import { Card, ErrorState } from "@core/ui";
import { loadNotes, type SavedNote } from "../services/load-notes";
import { OutboxBoard } from "./outbox-board";

function SavedList({ title, rows }: { title: string; rows: SavedNote[] }) {
  if (rows.length === 0) return null;
  return (
    <Card>
      <h3>{title}</h3>
      <ul className="mt-2 grid gap-2">{rows.map((row) => <li key={row.id} className="long-text">{row.label}</li>)}</ul>
    </Card>
  );
}

/** Feed notes that are kept on the phone when there is no signal and saved when it comes back. Shown on Barn care. */
export async function OfflineNotes() {
  const { feed, words, failed } = await loadNotes();
  return (
    <section aria-labelledby="notes-h" className="grid gap-3">
      <h2 id="notes-h">Quick feed notes</h2>
      <OutboxBoard />
      {failed ? <ErrorState title="Your saved notes didn't load" body="Nothing is lost. Reload the page to try again." /> : null}
      <SavedList title="Saved feed notes" rows={feed} />
      <SavedList title="Saved words" rows={words} />
    </section>
  );
}
