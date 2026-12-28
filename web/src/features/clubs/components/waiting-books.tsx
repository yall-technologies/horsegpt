import { DoorRow, Part, Rows } from "@core/desk/bits";
import { handedIn } from "../data/books";
import type { Rider } from "../data/roster";

export async function WaitingBooks({ group, riders }: { group: string; riders: Rider[] }) {
  const { rows, state } = await handedIn(group);
  return (
    <Part id="books" title="Record books to sign">
      {state === "error" ? <p role="alert" className="error-box">Books didn&rsquo;t load. Reload the page to try again.</p>
        : rows.length === 0 ? <p className="text-muted">None waiting. A book shows here when a rider hands it in.</p>
        : <Rows label="Record books to sign">{rows.map((p) => <DoorRow key={p.id} href={`/clubs/${group}/books/${p.id}`} icon="doc" title={p.title} words={riders.find((r) => r.id === p.rider_id)?.name} />)}</Rows>}
    </Part>
  );
}
