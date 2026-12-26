import { elSize, legs, numbers, round1, type ArenaEl, type Layout } from "../../domain/arena";

// Draws an arena layout as SVG. Used by the editor, the list thumbnails and the print page.
// Units in the drawing are the layout's own (feet or metres); the viewBox adds a margin for labels.

/** How much to blow up small marks (barrels, cones, lines) so they stay visible in a big arena. */
export const markScale = (l: Pick<Layout, "width" | "length" | "unit">) => Math.max(1, Math.max(l.width, l.length) / (l.unit === "m" ? 40 : 130));

export function ElShape({ e, unit, selected, vis = 1 }: { e: ArenaEl; unit: Layout["unit"]; selected?: boolean; vis?: number }) {
  const [w0, d] = elSize(e.type, unit);
  const k = (unit === "m" ? 0.3048 : 1) * vis; // scale for small marks
  const w = e.type === "barrel" || e.type === "cone" ? w0 * vis : w0;
  const stroke = selected ? "#095751" : "#14201F";
  const sw = (selected ? 0.9 : 0.6) * k;
  switch (e.type) {
    case "barrel":
      return <circle r={w / 2 + 0.6 * k} fill={selected ? "#E3F2EF" : "#F2C14E"} stroke={stroke} strokeWidth={sw} />;
    case "cone":
      return <path d={`M0 ${-w} L${w * 0.9} ${w * 0.7} L${-w * 0.9} ${w * 0.7}Z`} fill="#E58A3A" stroke={stroke} strokeWidth={sw} />;
    case "jump":
      return <><rect x={-w / 2} y={-d / 2} width={w} height={d} rx={0.3 * k} fill={selected ? "#E3F2EF" : "#FFFFFF"} stroke={stroke} strokeWidth={sw} />
        <line x1={-w / 2} x2={w / 2} y1={0} y2={0} stroke="#A12A1D" strokeWidth={0.5 * k} strokeDasharray={`${1.5 * k} ${1.5 * k}`} /></>;
    case "oxer":
      return <><rect x={-w / 2} y={-d / 2} width={w} height={d} rx={0.3 * k} fill={selected ? "#E3F2EF" : "#F8F4EA"} stroke={stroke} strokeWidth={sw} />
        <line x1={-w / 2} x2={w / 2} y1={-d / 2 + 0.6 * k} y2={-d / 2 + 0.6 * k} stroke="#A12A1D" strokeWidth={0.5 * k} />
        <line x1={-w / 2} x2={w / 2} y1={d / 2 - 0.6 * k} y2={d / 2 - 0.6 * k} stroke="#A12A1D" strokeWidth={0.5 * k} /></>;
    case "pole":
      return <rect x={-w / 2} y={-Math.max(d, 0.5 * k) / 2} width={w} height={Math.max(d, 0.5 * k)} fill="#8B5E34" stroke={stroke} strokeWidth={sw * 0.6} />;
    case "start":
      return <><line x1={-w / 2} x2={w / 2} y1={0} y2={0} stroke={stroke} strokeWidth={0.8 * k} strokeDasharray={`${2 * k} ${1.5 * k}`} />
        <circle cx={-w / 2} r={0.9 * k} fill={stroke} /><circle cx={w / 2} r={0.9 * k} fill={stroke} /></>;
  }
}

/** Static drawing (no interaction). */
export function ArenaSvg({ layout, title, showLegs = true, className }: { layout: Layout; title: string; showLegs?: boolean; className?: string }) {
  const { width: W, length: L, unit } = layout;
  const pad = Math.max(W, L) * 0.06;
  const no = numbers(layout.elements);
  return (
    <svg viewBox={`${-pad} ${-pad} ${W + pad * 2} ${L + pad * 2}`} role="img" aria-label={title} className={className}>
      <ArenaGround layout={layout} />
      {showLegs && <Legs layout={layout} />}
      {layout.elements.map((e) => (
        <g key={e.id} transform={`translate(${e.x} ${e.y}) rotate(${e.rot})`}><ElShape e={e} unit={unit} vis={markScale(layout)} /></g>
      ))}
      {layout.elements.map((e, i) => <ElLabel key={e.id} e={e} text={no[i] ?? ""} layout={layout} />)}
    </svg>
  );
}

export function ArenaGround({ layout }: { layout: Layout }) {
  const { width: W, length: L, unit } = layout;
  const step = unit === "m" ? 5 : 10;
  const fs = Math.max(W, L) * 0.028;
  return (
    <>
      <rect x={0} y={0} width={W} height={L} fill="#FBF8F1" stroke="#45504E" strokeWidth={Math.max(W, L) * 0.004} />
      {Array.from({ length: Math.floor(W / step) }, (_, i) => (i + 1) * step).filter((x) => x < W).map((x) => <line key={`x${x}`} x1={x} x2={x} y1={0} y2={L} stroke="#E5DDCC" strokeWidth={Math.max(W, L) * 0.0015} />)}
      {Array.from({ length: Math.floor(L / step) }, (_, i) => (i + 1) * step).filter((y) => y < L).map((y) => <line key={`y${y}`} x1={0} x2={W} y1={y} y2={y} stroke="#E5DDCC" strokeWidth={Math.max(W, L) * 0.0015} />)}
      <text x={W / 2} y={-fs * 0.6} textAnchor="middle" fontSize={fs} fill="#45504E">{round1(W)} {unit} wide</text>
      <text x={W + fs * 0.6} y={L / 2} textAnchor="middle" fontSize={fs} fill="#45504E" transform={`rotate(90 ${W + fs * 0.6} ${L / 2})`}>{round1(L)} {unit} long</text>
    </>
  );
}

export function Legs({ layout }: { layout: Layout }) {
  const fs = Math.max(layout.width, layout.length) * 0.024;
  return (
    <g aria-hidden="true">
      {legs(layout).map((g, i) => {
        const mx = (g.from.x + g.to.x) / 2, my = (g.from.y + g.to.y) / 2;
        const text = `${g.distance} ${layout.unit}${g.strides != null ? ` · ${g.strides} str` : ""}`;
        return (
          <g key={i}>
            <line x1={g.from.x} y1={g.from.y} x2={g.to.x} y2={g.to.y} stroke="#095751" strokeWidth={fs * 0.12} strokeDasharray={`${fs * 0.5} ${fs * 0.35}`} opacity={0.8} />
            <rect x={mx - text.length * fs * 0.29} y={my - fs * 0.75} width={text.length * fs * 0.58} height={fs * 1.3} rx={fs * 0.3} fill="#FFFFFF" stroke="#BFDDD8" strokeWidth={fs * 0.06} />
            <text x={mx} y={my + fs * 0.32} textAnchor="middle" fontSize={fs} fill="#08524C" fontWeight={600}>{text}</text>
          </g>
        );
      })}
    </g>
  );
}

export function ElLabel({ e, text, layout }: { e: ArenaEl; text: string; layout: Layout }) {
  const fs = Math.max(layout.width, layout.length) * 0.03;
  const [w] = elSize(e.type, layout.unit);
  const v = e.type === "barrel" || e.type === "cone" ? markScale(layout) : 1;
  const off = e.type === "barrel" || e.type === "cone" ? (w * v) / 2 + fs * 0.9 : fs * 1.2;
  return (
    <g aria-hidden="true" pointerEvents="none">
      <circle cx={e.x + off} cy={e.y - off} r={fs * 0.75} fill="#14201F" />
      <text x={e.x + off} y={e.y - off + fs * 0.35} textAnchor="middle" fontSize={text.length > 2 ? fs * 0.55 : fs * 0.95} fill="#FFFFFF" fontWeight={700}>{text === "Start" ? "S" : text}</text>
    </g>
  );
}
