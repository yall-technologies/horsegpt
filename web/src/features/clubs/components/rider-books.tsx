import { DoorRow, Fold, Part, Rows } from "@core/desk/bits";
import { riderProjects } from "../data/books";
import { BOOK_STATES } from "../domain/kinds";
import { ProjectForm } from "./project-form";

export async function RiderBooks({ group, rider, family }: { group: string; rider: string; family: boolean }) {
  const { rows, state } = await riderProjects(rider);
  return (
    <Part id="books" title="Record books">
      {state === "error" ? <p role="alert" className="error-box">Books didn&rsquo;t load. Reload the page to try again.</p>
        : rows.length === 0 ? <p className="text-muted">{family ? "A record book keeps hours, money and the story of a project. Start one below." : "No record books yet."}</p>
        : <Rows label="Record books">{rows.map((p) => <DoorRow key={p.id} href={`/clubs/${group}/books/${p.id}`} icon="doc" title={p.title} words={BOOK_STATES[p.status]} />)}</Rows>}
      {family && <Fold title="New project"><ProjectForm group={group} rider={rider} /></Fold>}
    </Part>
  );
}
