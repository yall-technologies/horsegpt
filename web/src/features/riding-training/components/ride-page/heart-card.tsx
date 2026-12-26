import { Card } from "@core/ui/card";
import { MS_PER_SECOND } from "@core/config/units";
import { rideHeart } from "../../data/rides";
import { heartZones, readBeats } from "../../domain/heart";
import { clock } from "../../domain/ride-core";

const W = 320;
const H = 120;
const PAD = 8;

/** Heart rate through the ride, when there are readings. */
export async function HeartCard({ logId, animalId }: { logId: string; animalId: string | null }) {
  const heart = await rideHeart(logId, animalId);
  if (!heart) return null;
  const beats = readBeats(heart.samples);
  const t0 = beats[0]?.t ?? 0, span = Math.max(MS_PER_SECOND, (beats[beats.length - 1]?.t ?? 0) - t0);
  const low = Math.min(...beats.map((b) => b.bpm), heart.avg), range = Math.max(1, heart.max - low);
  const line = beats.map((b) => `${(PAD + ((b.t - t0) / span) * (W - PAD * 2)).toFixed(1)},${(H - PAD - ((b.bpm - low) / range) * (H - PAD * 2)).toFixed(1)}`).join(" ");
  return (
    <Card className="grid gap-3">
      <h2>Heart rate</h2>
      <p><span className="font-semibold">Average</span> {heart.avg} beats a minute. <span className="font-semibold">Highest</span> {heart.max} beats a minute.</p>
      {beats.length > 1 && (
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Heart rate through the ride, from ${low} to ${heart.max} beats a minute over ${clock(span)}.`} className="w-full rounded-[12px] border border-line bg-side">
          <polyline points={line} fill="none" stroke="#095751" strokeWidth={2} strokeLinejoin="round" />
        </svg>
      )}
      <ul className="grid gap-1 text-[15px]" aria-label="Time in each effort zone">
        {heartZones(beats, heart.horseMax).map((z) => (
          <li key={z.label} className="flex flex-wrap justify-between gap-2 border-t border-line pt-1">
            <span><span className="font-semibold">{z.label}</span>, {z.toPct === null ? `${z.fromPct}% and up` : `${z.fromPct}% to ${z.toPct}%`}</span>
            <span className="num">{clock(z.ms)}</span>
          </li>
        ))}
      </ul>
      <p className="text-[14px] text-muted">The percents are shares of the highest reading seen on this horse ({heart.horseMax}). This is only what was recorded, not a health check.</p>
    </Card>
  );
}
