import { elSize, fromFt, legs, numbers, round1, type ArenaEl, type Layout } from "../../domain/arena";

// Draws an arena layout as SVG. Used by the editor, the list thumbnails and the print page.
// Units in the drawing are the layout's own (feet or metres); the viewBox adds a margin for labels.

/** Arena sides at which small marks are drawn true to size; bigger arenas blow them up so they stay visible. */
const TRUE_SIZE_SIDE = { ft: 130, m: 40 };
export const markScale = (l: Pick<Layout, "width" | "length" | "unit">) => Math.max(1, Math.max(l.width, l.length) / TRUE_SIZE_SIDE[l.unit]);
const longSide = (l: Pick<Layout, "width" | "length">) => Math.max(l.width, l.length);

/** Margin round the arena, as a share of its long side. */
const MARGIN = { share: 0.06 };
export function viewBoxOf(l: Pick<Layout, "width" | "length">) {
  const pad = longSide(l) * MARGIN.share;
  return { x: -pad, y: -pad, w: l.width + pad * 2, h: l.length + pad * 2 };
}
export const viewBoxText = (b: ReturnType<typeof viewBoxOf>) => `${b.x} ${b.y} ${b.w} ${b.h}`;

const INK = "#14201F";
const TEAL = "#095751";
const RED = "#A12A1D";
const PICKED = "#E3F2EF";
// Line weights and corner sizes, in feet.
const DRAW = { line: 0.6, picked: 0.9, rim: 0.6, corner: 0.3, mid: 0.5, dash: 1.5, pole: 0.5, poleLine: 0.6, start: 0.8, startDash: 2, post: 0.9, letter: 2.2 };
const CONE = { base: 0.9, foot: 0.7 };
const BEND = { out: 0.8, dot: 0.45 };
/** A letter's box, at least this share of the arena's long side so it can be read. */
const LETTER = { share: 0.05, text: 0.75, drop: 0.27 };

type ShapeProps = { e: ArenaEl; layout: Layout; selected?: boolean };

export function ElShape({ e, layout, selected }: ShapeProps) {
  const vis = markScale(layout);
  const size = elSize(e.type, layout.unit);
  const k = fromFt(1, layout.unit) * vis;
  const stroke = selected ? TEAL : INK;
  const sw = (selected ? DRAW.picked : DRAW.line) * k;
  const { w, d } = size;
  const band = (y: number) => <line x1={-w / 2} x2={w / 2} y1={y} y2={y} stroke={RED} strokeWidth={DRAW.mid * k} />;
  const box = (fill: string) => <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={DRAW.corner * k} fill={selected ? PICKED : fill} stroke={stroke} strokeWidth={sw} />;
  switch (e.type) {
    case "barrel":
      return <circle r={(w * vis) / 2 + DRAW.rim * k} fill={selected ? PICKED : "#F2C14E"} stroke={stroke} strokeWidth={sw} />;
    case "cone": {
      const c = w * vis;
      return <path d={`M0 ${-c} L${c * CONE.base} ${c * CONE.foot} L${-c * CONE.base} ${c * CONE.foot}Z`} fill="#E58A3A" stroke={stroke} strokeWidth={sw} />;
    }
    case "upright": {
      const r = w * vis * BEND.out;
      return <><rect x={-r} y={-r} width={r * 2} height={r * 2} transform="rotate(45)" fill={selected ? PICKED : "#FFFFFF"} stroke={stroke} strokeWidth={sw} />
        <circle r={w * vis * BEND.dot} fill={RED} /></>;
    }
    case "letter": {
      const side = Math.max(w * vis, longSide(layout) * LETTER.share);
      return <><rect x={-side / 2} y={-side / 2} width={side} height={side} rx={DRAW.corner * k} fill={selected ? PICKED : "#FFFFFF"} stroke={stroke} strokeWidth={sw / 2} />
        <text y={side * LETTER.drop} textAnchor="middle" fontSize={side * LETTER.text} fontWeight={700} fill={INK} data-no-translate>{e.label ?? ""}</text></>;
    }
    case "jump":
      return <>{box("#FFFFFF")}<line x1={-w / 2} x2={w / 2} y1={0} y2={0} stroke={RED} strokeWidth={DRAW.mid * k} strokeDasharray={`${DRAW.dash * k} ${DRAW.dash * k}`} /></>;
    case "oxer":
      return <>{box("#F8F4EA")}{band(-d / 2 + DRAW.poleLine * k)}{band(d / 2 - DRAW.poleLine * k)}</>;
    case "pole": {
      const h = Math.max(d, DRAW.pole * k);
      return <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="#8B5E34" stroke={stroke} strokeWidth={sw / 2} />;
    }
    case "start":
      return <><line x1={-w / 2} x2={w / 2} y1={0} y2={0} stroke={stroke} strokeWidth={DRAW.start * k} strokeDasharray={`${DRAW.startDash * k} ${DRAW.dash * k}`} />
        <circle cx={-w / 2} r={DRAW.post * k} fill={stroke} /><circle cx={w / 2} r={DRAW.post * k} fill={stroke} /></>;
  }
}

/** Static drawing (no interaction). */
export function ArenaSvg({ layout, title, showLegs = true, className }: { layout: Layout; title: string; showLegs?: boolean; className?: string }) {
  return (
    <svg viewBox={viewBoxText(viewBoxOf(layout))} role="img" aria-label={title} className={className}>
      <ArenaGround layout={layout} />
      {showLegs && <Legs layout={layout} />}
      {layout.elements.map((e) => (
        <g key={e.id} transform={`translate(${e.x} ${e.y}) rotate(${e.rot})`}><ElShape e={e} layout={layout} /></g>
      ))}
      <ElLabels layout={layout} />
    </svg>
  );
}

const GRID = { ft: 10, m: 5 };
const GROUND = { text: 0.028, edge: 0.004, grid: 0.0015, gap: 0.6 };
export function ArenaGround({ layout }: { layout: Layout }) {
  const { width: W, length: L, unit } = layout;
  const step = GRID[unit], long = longSide(layout);
  const fs = long * GROUND.text;
  const lines = (side: number) => Array.from({ length: Math.floor(side / step) }, (_, i) => (i + 1) * step).filter((v) => v < side);
  return (
    <>
      <rect x={0} y={0} width={W} height={L} fill="#FBF8F1" stroke="#45504E" strokeWidth={long * GROUND.edge} />
      {lines(W).map((x) => <line key={`x${x}`} x1={x} x2={x} y1={0} y2={L} stroke="#E5DDCC" strokeWidth={long * GROUND.grid} />)}
      {lines(L).map((y) => <line key={`y${y}`} x1={0} x2={W} y1={y} y2={y} stroke="#E5DDCC" strokeWidth={long * GROUND.grid} />)}
      <text x={W / 2} y={-fs * GROUND.gap} textAnchor="middle" fontSize={fs} fill="#45504E">{`${round1(W)} ${unit}`}</text>
      <text x={W + fs * GROUND.gap} y={L / 2} textAnchor="middle" fontSize={fs} fill="#45504E" transform={`rotate(90 ${W + fs * GROUND.gap} ${L / 2})`}>{`${round1(L)} ${unit}`}</text>
    </>
  );
}

// Distance labels on the drawing, as shares of the arena's long side (text) and of the text size (the rest).
const LEG = { text: 0.024, line: 0.12, dash: 0.5, gap: 0.35, half: 0.29, char: 0.58, up: 0.75, high: 1.3, round: 0.3, edge: 0.06, drop: 0.32 };
export function Legs({ layout }: { layout: Layout }) {
  const fs = longSide(layout) * LEG.text;
  return (
    <g aria-hidden="true">
      {legs(layout).map((g) => {
        const mx = (g.from.x + g.to.x) / 2, my = (g.from.y + g.to.y) / 2;
        const text = `${g.distance} ${layout.unit}${g.strides != null ? ` · ${g.strides} str` : ""}`;
        return (
          <g key={`${g.from.id}-${g.to.id}`}>
            <line x1={g.from.x} y1={g.from.y} x2={g.to.x} y2={g.to.y} stroke={TEAL} strokeWidth={fs * LEG.line} strokeDasharray={`${fs * LEG.dash} ${fs * LEG.gap}`} />
            <rect x={mx - text.length * fs * LEG.half} y={my - fs * LEG.up} width={text.length * fs * LEG.char} height={fs * LEG.high} rx={fs * LEG.round} fill="#FFFFFF" stroke="#BFDDD8" strokeWidth={fs * LEG.edge} />
            <text x={mx} y={my + fs * LEG.drop} textAnchor="middle" fontSize={fs} fill="#08524C" fontWeight={600}>{text}</text>
          </g>
        );
      })}
    </g>
  );
}

// Number tags beside each item, as shares of the arena's long side (text) and of the text size (the rest).
const TAG = { text: 0.03, off: 0.9, away: 1.2, r: 0.75, drop: 0.35, long: 0.55, short: 0.95 };
/** The course numbers beside the items. Letters are drawn as their own shape, so they get none. */
export function ElLabels({ layout }: { layout: Layout }) {
  const fs = longSide(layout) * TAG.text;
  const no = numbers(layout.elements);
  return (
    <g aria-hidden="true" pointerEvents="none">
      {layout.elements.map((e, i) => {
        if (e.type === "letter") return null;
        const small = e.type === "barrel" || e.type === "cone" || e.type === "upright";
        const off = small ? (elSize(e.type, layout.unit).w * markScale(layout)) / 2 + fs * TAG.off : fs * TAG.away;
        const text = e.type === "start" ? "S" : (no[i] ?? "");
        return (
          <g key={e.id}>
            <circle cx={e.x + off} cy={e.y - off} r={fs * TAG.r} fill={INK} />
            <text x={e.x + off} y={e.y - off + fs * TAG.drop} textAnchor="middle" fontSize={text.length > 2 ? fs * TAG.long : fs * TAG.short} fill="#FFFFFF" fontWeight={700} data-no-translate>{text}</text>
          </g>
        );
      })}
    </g>
  );
}
