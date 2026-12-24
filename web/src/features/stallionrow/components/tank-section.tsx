import { Card, ErrorState } from "@core/ui";
import { loadHome } from "../services/load-home";
import { RecordForm } from "./record-form";

/** Semen tanks and straws on hand, shown on the Breeding screen. */
export async function TankSection() {
  const data = await loadHome();
  return (
    <section aria-labelledby="tanks-h" className="grid gap-3">
      <h2 id="tanks-h">Semen tanks</h2>
      {data.error ? <ErrorState title="Your tanks didn't load" body="Reload the page to try again." /> : null}
      {data.rows.length > 0 ? (
        <ul className="grid gap-2">{data.rows.map((row) => <li key={row.id}><Card>{row.label} straws</Card></li>)}</ul>
      ) : null}
      <RecordForm defaultAnimalId={data.animalUuid} horses={data.horses} />
    </section>
  );
}
