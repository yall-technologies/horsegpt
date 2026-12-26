import { notFound } from "next/navigation";
import { Part } from "@core/desk/bits";
import { careFor } from "../data/care";
import { oneRider } from "../data/roster";
import { ClubFrame } from "./club-frame";
import { HealthForm } from "./health-form";
import { HealthView } from "./health-view";
import { PickupsPart } from "./pickups-part";

export async function HealthPage({ params }: { params: Promise<{ id: string; riderId: string }> }) {
  const { id, riderId } = await params;
  return (
    <ClubFrame id={id} tab="riders" title="Health form">
      {async (club) => {
        const r = await oneRider(club.id, riderId);
        if (!r) notFound();
        const { health, pickups } = await careFor([r.id]), form = health.rows[0];
        const failed = health.state === "error" || pickups.state === "error";
        if (failed) return <p role="alert" className="error-box">This didn&rsquo;t load. Reload the page to try again.</p>;
        return (
          <>
            <Part id="form" title={r.name}>
              <p className="text-muted">Only the family and the club&rsquo;s leaders can open this.</p>
              {r.mine ? <HealthForm rider={r.id} health={form} /> : form ? <HealthView health={form} /> : <p className="text-muted">No health form yet. The family fills it in from their screen.</p>}
            </Part>
            <PickupsPart rider={r.id} pickups={pickups.rows} family={r.mine} />
          </>
        );
      }}
    </ClubFrame>
  );
}
