import qrcode from "qrcode-generator";

const QUIET = 4;
const SIZE = 240;

export function JoinQr({ text, label }: { text: string; label: string }) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const cells: string[] = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (qr.isDark(r, c)) cells.push(`M${c + QUIET} ${r + QUIET}h1v1h-1z`);
    }
  }
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${n + QUIET * 2} ${n + QUIET * 2}`} width={SIZE} height={SIZE} shapeRendering="crispEdges" className="rounded-[12px] bg-white">
      <rect width="100%" height="100%" fill="#fff" />
      <path d={cells.join("")} fill="#111" />
    </svg>
  );
}
