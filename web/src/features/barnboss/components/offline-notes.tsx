import { Card } from "@core/ui";
import { loadHome } from "../services/load-home";
import { OutboxBoard } from "./outbox-board";

/** Feed notes that are kept on the phone when there is no signal and saved when it comes back. Shown on Barn care. */
export async function OfflineNotes() {
  const { outboxRows } = await loadHome();
  return (
    <section aria-labelledby="notes-h" className="grid gap-3">
      <h2 id="notes-h">Feed notes, with or without signal</h2>
      <OutboxBoard />
      {outboxRows.length > 0 ? (
        <Card><ul className="grid gap-2">{outboxRows.map((row) => <li key={row.id} className="long-text">{row.label}</li>)}</ul></Card>
      ) : null}
    </section>
  );
}
