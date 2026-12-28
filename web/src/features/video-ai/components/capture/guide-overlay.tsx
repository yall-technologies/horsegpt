import { GUIDE_LINE_Y, guideSpots } from "../../domain/capture";

const W = 1600;
const H = 900;
const RING = 34;

/** Light lines over the camera picture: the timer line and roughly where each turn should sit. */
export function GuideOverlay({ turns }: { turns: [number, number][] }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <g fill="none" stroke="#f5c542" strokeWidth={4} strokeOpacity={0.8}>
        <line x1={0} x2={W} y1={GUIDE_LINE_Y * H} y2={GUIDE_LINE_Y * H} strokeDasharray="24 14" />
        {guideSpots(turns).map((s, k) => <ellipse key={k} cx={s.x * W} cy={s.y * H} rx={RING} ry={RING / 2} />)}
      </g>
    </svg>
  );
}
