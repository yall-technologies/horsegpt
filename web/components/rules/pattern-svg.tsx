import type { ReactNode } from "react";
import type { PatternKey } from "@/lib/rules/patterns";

// Pattern drawings. Coordinates are in feet, start line at the bottom. Route = dashed teal, markers = gold.
const TEAL = "#095751";
const GOLD = "#F2C14E";
const GOLD_INK = "#7A5A10";
const INK = "#14201F";
const LINE = "#C9BEA6";

function Frame({ w, h, title, desc, children }: { w: number; h: number; title: string; desc: string; children: ReactNode }) {
  const id = `pt-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <svg viewBox={`-10 -10 ${w + 20} ${h + 20}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="h-auto max-h-[440px] w-full max-w-[520px]"
      style={{ fontFamily: "Inter, system-ui, sans-serif" }} data-pattern-svg>
      <title id={`${id}-t`}>{title}</title>
      <desc id={`${id}-d`}>{desc}</desc>
      <rect x="0" y="0" width={w} height={h} rx="6" fill="#F8F4EA" stroke={LINE} strokeWidth="1.5" />
      {children}
    </svg>
  );
}

const Label = ({ x, y, children, size = 7, color = INK, anchor = "middle" }: { x: number; y: number; children: ReactNode; size?: number; color?: string; anchor?: "start" | "middle" | "end" }) => (
  <text x={x} y={y} fontSize={size} fill={color} textAnchor={anchor} fontWeight={600} stroke="#F8F4EA" strokeWidth={1.6} paintOrder="stroke">{children}</text>
);

const Dim = ({ x1, y1, x2, y2, text, dx = 0, dy = -3 }: { x1: number; y1: number; x2: number; y2: number; text: string; dx?: number; dy?: number }) => (
  <g>
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={GOLD_INK} strokeWidth="0.8" strokeDasharray="2 2" />
    <Label x={(x1 + x2) / 2 + dx} y={(y1 + y2) / 2 + dy} size={6.5} color={GOLD_INK}>{text}</Label>
  </g>
);

const StartLine = ({ x1, x2, y, label = "Start / finish" }: { x1: number; x2: number; y: number; label?: string }) => (
  <g>
    <line x1={x1} y1={y} x2={x2} y2={y} stroke={INK} strokeWidth="1.5" />
    <Label x={(x1 + x2) / 2} y={y + 8} size={6.5}>{label}</Label>
  </g>
);

const Route = ({ d }: { d: string }) => <path d={d} fill="none" stroke={TEAL} strokeWidth="1.6" strokeDasharray="4 3" strokeLinecap="round" />;

function Barrel({ x, y, n }: { x: number; y: number; n: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r="3.5" fill={GOLD} stroke={GOLD_INK} strokeWidth="1" />
      <Label x={x} y={y + 2.3} size={5}>{n}</Label>
    </g>
  );
}
const Pole = ({ x, y, label, dx = 5 }: { x: number; y: number; label?: string; dx?: number }) => (
  <g><circle cx={x} cy={y} r="1.8" fill={GOLD_INK} />{label && <Label x={x + dx} y={y + 2} size={6} anchor="start">{label}</Label>}</g>
);

// Loop of radius r around (cx, cy). cw = clockwise on screen.
const loop = (cx: number, cy: number, r: number, cw: boolean, from: "s" | "w" | "e") => {
  const p = { s: [cx, cy + r], w: [cx - r, cy], e: [cx + r, cy] }[from];
  const q = { s: [cx, cy - r], w: [cx + r, cy], e: [cx - r, cy] }[from];
  const sweep = cw ? 1 : 0;
  return `M ${p[0]} ${p[1]} A ${r} ${r} 0 1 ${sweep} ${q[0]} ${q[1]} A ${r} ${r} 0 1 ${sweep} ${p[0]} ${p[1]}`;
};

function Barrels() {
  // Arena 130 x 190 ft, start line at y = 180 (bottom). Barrel 1 (right) and 2 (left) 60 ft up and 90 ft apart;
  // barrel 3 is 105 ft from each. Route: right turn around 1, left turns around 2 and 3, then home.
  const W = 130, H = 190, base = 180, r = 8;
  const b1 = { x: 110, y: base - 60 }, b2 = { x: 20, y: base - 60 };
  const b3 = { x: 65, y: base - 60 - Math.sqrt(105 * 105 - 45 * 45) };
  const route = [
    `M 63 ${base}`,
    `L ${b1.x - r} ${b1.y + 2}`,                                         // up the inside of barrel 1
    `A ${r} ${r} 0 1 1 ${b1.x - 5.6} ${b1.y + 5.7}`,                    // right turn, nearly a full circle
    `L ${b2.x + 7.5} ${b2.y + 2.8}`,                                     // across to barrel 2
    `A ${r} ${r} 0 1 0 ${b2.x + 5.6} ${b2.y + 5.7}`,                    // left turn
    `L ${b3.x + r} ${b3.y + 2}`,                                         // up to barrel 3
    `A ${r} ${r} 0 1 0 ${b3.x + 4} ${b3.y + 6.9}`,                      // left turn
    `L 67 ${base}`,                                                      // home
  ].join(" ");
  return (
    <Frame w={W} h={H} title="Cloverleaf barrel pattern" desc="Three barrels in a triangle. Barrels 1 and 2 are 60 feet past the start line and 90 feet apart; barrel 3 is 105 feet from each. The route turns barrel 1 (right) to the right, then barrels 2 and 3 to the left, then runs home.">
      <StartLine x1={50} x2={80} y={base} />
      <Dim x1={b2.x} y1={b1.y + 22} x2={b1.x} y2={b1.y + 22} text="90 ft" dx={-22} dy={7} />
      <Dim x1={123} y1={base} x2={123} y2={b1.y} text="60 ft" dx={-1} dy={-14} />
      <Dim x1={b2.x} y1={b2.y} x2={b3.x} y2={b3.y} text="105 ft" dx={-13} />
      <Dim x1={b1.x} y1={b1.y} x2={b3.x} y2={b3.y} text="105 ft" dx={13} />
      <Route d={route} />
      <Barrel x={b1.x} y={b1.y} n="1" /><Barrel x={b2.x} y={b2.y} n="2" /><Barrel x={b3.x} y={b3.y} n="3" />
    </Frame>
  );
}

function Poles() {
  const W = 100, H = 150, base = 140, xs = 50;
  const ys = Array.from({ length: 6 }, (_, i) => base - 21 * (i + 1));
  const weave = (from: number, to: number, startLeft: boolean) => {
    const seq = from > to ? ys.slice(to, from).reverse() : ys.slice(from, to);
    let left = startLeft;
    return seq.map((y) => { const x = left ? xs - 6 : xs + 6; left = !left; return `L ${x} ${y}`; }).join(" ");
  };
  return (
    <Frame w={W} h={H} title="Pole bending pattern" desc="Six poles in a line, 21 feet apart, the first 21 feet past the start line. Run down beside the poles, turn the far pole, weave back, turn the first pole, weave out again, turn the far pole and run home.">
      <StartLine x1={30} x2={70} y={base} />
      <Route d={`M 30 ${base} L 30 ${(ys[5] ?? 0) - 6} L ${xs + 6} ${(ys[5] ?? 0) - 6} ${weave(5, 0, false)} L ${xs} ${(ys[0] ?? 0) + 7} ${weave(0, 6, true)} L ${xs} ${(ys[5] ?? 0) - 7} L 70 ${ys[5]} L 70 ${base}`} />
      {ys.map((y) => <Pole key={y} x={xs} y={y} />)}
      <Label x={25} y={(ys[0] ?? 0) + 2} size={6} anchor="end">Pole 1</Label>
      <Label x={25} y={(ys[5] ?? 0) + 2} size={6} anchor="end">Pole 6</Label>
      <Dim x1={88} y1={base} x2={88} y2={ys[0] ?? 0} text="21 ft" dy={-1} />
      <Dim x1={88} y1={ys[0] ?? 0} x2={88} y2={ys[1] ?? 0} text="21 ft" dy={-1} />
    </Frame>
  );
}

function Keyhole() {
  const W = 60, H = 130, base = 120, neckTop = base - 85;
  return (
    <Frame w={W} h={H} title="Keyhole race pattern" desc="A keyhole drawn on the ground: a neck 10 feet long that opens into a circle, 75 feet past the start line. Run in through the neck, turn inside the circle, and run back out.">
      <StartLine x1={15} x2={45} y={base} />
      <line x1={27.5} y1={base - 75} x2={27.5} y2={neckTop} stroke={INK} strokeWidth="1" />
      <line x1={32.5} y1={base - 75} x2={32.5} y2={neckTop} stroke={INK} strokeWidth="1" />
      <circle cx={30} cy={neckTop - 10} r={10} fill="none" stroke={INK} strokeWidth="1" />
      <Pole x={27.5} y={base - 75} /><Pole x={32.5} y={base - 75} /><Pole x={27.5} y={neckTop} /><Pole x={32.5} y={neckTop} />
      <Route d={`M 30 ${base} L 30 ${neckTop - 4} A 5 5 0 1 1 30.1 ${neckTop - 4}`} />
      <Dim x1={8} y1={base} x2={8} y2={base - 75} text="75 ft" />
      <Dim x1={45} y1={base - 75} x2={45} y2={neckTop} text="10 ft" />
    </Frame>
  );
}

function Stake() {
  const W = 60, H = 140, base = 130;
  const a = base - 20, b = base - 120;
  return (
    <Frame w={W} h={H} title="Stake race pattern" desc="Two poles in a line, pole A 20 feet past the start line and pole B 120 feet past it. Ride to pole B, turn it, turn pole A the other way, turn pole B again and run home: a figure eight.">
      <StartLine x1={15} x2={45} y={base} />
      <Route d={`M 22 ${base} L 22 ${b} A 8 8 0 0 1 38 ${b} L 22 ${a} A 8 8 0 0 0 38 ${a} L 22 ${b} A 8 8 0 0 0 38 ${b - 0.1} L 38 ${base}`} />
      <Pole x={30} y={a} label="Pole A" dx={11} /><Pole x={30} y={b} label="Pole B" dx={11} />
      <Dim x1={8} y1={base} x2={8} y2={a} text="20 ft" />
      <Dim x1={8} y1={a} x2={8} y2={b} text="100 ft" />
    </Frame>
  );
}

function Goat() {
  const W = 60, H = 130, base = 120, stake = base - 100;
  return (
    <Frame w={W} h={H} title="Goat tying layout" desc="The goat is tied to a stake with a 10-foot rope, 100 feet past the start line. Ride to the goat, get off, catch it, and tie three legs.">
      <StartLine x1={10} x2={50} y={base} label="Start line" />
      <Route d={`M 30 ${base} L 30 ${stake + 12}`} />
      <circle cx={30} cy={stake} r={10} fill="none" stroke={LINE} strokeDasharray="2 2" />
      <Pole x={30} y={stake} label="Stake" />
      <line x1={30} y1={stake} x2={37} y2={stake + 7} stroke={GOLD_INK} strokeWidth="0.8" />
      <circle cx={37} cy={stake + 7} r={2.5} fill={GOLD} stroke={GOLD_INK} />
      <Label x={44} y={stake + 14} size={6} anchor="start">Goat</Label>
      <Dim x1={8} y1={base} x2={8} y2={stake} text="100 ft" />
      <Label x={30} y={stake - 13} size={6} color={GOLD_INK}>10 ft rope</Label>
    </Frame>
  );
}

export function PatternDrawing({ k }: { k: PatternKey }) {
  switch (k) {
    case "barrels": return <Barrels />;
    case "poles": return <Poles />;
    case "keyhole": return <Keyhole />;
    case "stake": return <Stake />;
    case "goat": return <Goat />;
  }
}
