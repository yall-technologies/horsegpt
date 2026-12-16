import qrcode from "qrcode-generator";

// A QR code drawn as plain SVG on the server (qrcode-generator, MIT). Dark squares on white with a quiet zone.
export function QrCode({ text, label, size = 240 }: { text: string; label: string; size?: number }) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const q = 4;
  const cells: string[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) cells.push(`M${c + q} ${r + q}h1v1h-1z`);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${n + q * 2} ${n + q * 2}`} width={size} height={size} shapeRendering="crispEdges" className="rounded-[12px] bg-white">
      <rect width="100%" height="100%" fill="#fff" />
      <path d={cells.join("")} fill="#111" />
    </svg>
  );
}
