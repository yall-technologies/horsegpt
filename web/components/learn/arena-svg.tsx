import { MARGIN, PX, arenaSize, markers, pathD, toPx, type ArenaKind, type Point } from "@/lib/learn/arena";

// The arena drawn to scale: fence, letters (or numbered cones), the ride's path, and the horse marker.
export function ArenaSvg({ kind, points, progress, horse, highlight, title, className }: {
  kind: ArenaKind; points: Point[]; progress?: number; horse?: Point | null; highlight?: string | null; title: string; className?: string;
}) {
  const { w, h } = arenaSize(kind);
  const W = w * PX + MARGIN * 2;
  const H = h * PX + MARGIN * 2 + (kind === "western" ? 0 : 40);
  const d = pathD(points);
  const hp = horse ? toPx(horse) : null;
  const western = kind === "western";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role={title ? "img" : undefined} aria-label={title || undefined} aria-hidden={title ? undefined : true} className={className} preserveAspectRatio="xMidYMin meet">
      <rect x={MARGIN} y={MARGIN} width={w * PX} height={h * PX} rx={western ? 18 : 2} fill={western ? "#F3EEE2" : "#FAF6EC"} stroke="#B8AB8D" strokeWidth={3} />
      {!western && (
        <>
          <line x1={MARGIN + (w * PX) / 2} y1={MARGIN} x2={MARGIN + (w * PX) / 2} y2={MARGIN + h * PX} stroke="#E5DDCC" strokeDasharray="6 8" />
          <rect x={MARGIN + (w * PX) / 2 - 22} y={MARGIN + h * PX - 2} width={44} height={6} fill="#FFFFFF" />
        </>
      )}
      {markers(kind).map((m) => {
        const p = toPx(m);
        const on = highlight && highlight.toLowerCase() === m.name.toLowerCase();
        if (western) {
          const label = m.name === "start" ? "Start" : m.name === "end" ? "End" : m.name.replace("C", "");
          return (
            <g key={m.name}>
              {m.name.startsWith("C") ? <path d={`M${p.x} ${p.y - 13} L${p.x + 9} ${p.y + 7} L${p.x - 9} ${p.y + 7} Z`} fill={on ? "#0B6E66" : "#E39B3A"} /> :
                <rect x={p.x - 6} y={p.y - 6} width={12} height={12} rx={2} fill={on ? "#0B6E66" : "#4A5553"} />}
              <text x={p.x + 14} y={p.y + 5} fontSize={15} fontWeight={700} fill="#14201F">{label}</text>
            </g>
          );
        }
        const lx = m.edge ? (m.x === 0 ? p.x - 15 : m.x === w ? p.x + 15 : p.x) : p.x + 12;
        const ly = m.edge ? (m.y === 0 ? p.y - 10 : m.y === h ? p.y + 22 : p.y + 5) : p.y + 5;
        return (
          <g key={m.name}>
            {m.edge ? <circle cx={p.x} cy={p.y} r={4} fill="#B8AB8D" /> : <circle cx={p.x} cy={p.y} r={3} fill="#D7CCB4" />}
            <text x={lx} y={ly} textAnchor="middle" fontSize={on ? 18 : 15} fontWeight={700} fill={on ? "#0B6E66" : "#14201F"}>{m.name}</text>
          </g>
        );
      })}
      {points.length > 1 && (
        <>
          <path d={d} fill="none" stroke="#C9DCD8" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
          <path d={d} fill="none" stroke="#0B6E66" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" pathLength={1}
            strokeDasharray="1 1" strokeDashoffset={1 - Math.max(0, Math.min(1, progress ?? 1))} />
        </>
      )}
      {hp && (
        <g>
          <circle cx={hp.x} cy={hp.y} r={12} fill="#F2C14E" stroke="#14201F" strokeWidth={2} />
          <circle cx={hp.x} cy={hp.y} r={4} fill="#14201F" />
        </g>
      )}
      <text x={W / 2} y={H - 8} textAnchor="middle" fontSize={13} fill="#4A5553">{western ? "Cones are numbered in order. Start at the square." : `${w} x ${h} m. Enter at A.`}</text>
    </svg>
  );
}
