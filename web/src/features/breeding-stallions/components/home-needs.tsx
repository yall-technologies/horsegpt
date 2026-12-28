import "server-only";
import { loadHomeNeeds } from "../services/load-home-needs";
import { HomeRow } from "./home-row";

/** Whatever someone is waiting on me for, at the top. Nothing shows when nothing is waiting. */
export async function HomeNeeds({ today }: { today: string }) {
  const { needs, failed } = await loadHomeNeeds(today);
  if (!needs.length && !failed) return null;
  return (
    <section aria-labelledby="needs-h" className="grid gap-2">
      <h2 id="needs-h">Needs you</h2>
      {failed && <p role="alert" className="error-box">Some requests or orders couldn&apos;t be read. Try again in a minute.</p>}
      {needs.map((n) => <HomeRow key={n.key} href={n.href} title={n.words} icon="bell" strong />)}
    </section>
  );
}
