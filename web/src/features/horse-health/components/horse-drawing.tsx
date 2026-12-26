// A standing horse seen from its right side, 100 by 100. The spots on the health lists are placed on this drawing.
const BODY = "M78 11 L79 6 L81.5 10.5 C84 13 87 18 90 24 C92 27 92.5 29 91 31 C89.5 33 87 32.5 85 30.5 C82.5 28.5 80 28 78 28.5 C76 31 74 35 72.5 39 C71 44 69 49 66.5 53 L65.8 60 C65.6 64 65.2 67 65 70 L64.2 79 L63.6 85 C64.6 87 66 89 67.4 91.5 L68 94.5 L61.6 94.5 L61.4 90 C60.8 87 60.8 85 60.8 82 L60.6 72 C60.4 68 60 64 59.4 59 C56 59.6 52 60.6 47 60.4 C42 60.2 37 58 33.5 55.5 C32.5 58 30 61 27.5 63 C25.4 65 23.8 67 23.4 69.5 C23 73 22.6 76 22.2 79 L21.8 84.5 C22.6 87 24 89 25.6 91.5 L26.2 94.5 L19.4 94.5 L19.4 89 C18.8 86 18.8 83 18.8 80 L18.2 71 C17.8 68 18.6 65 19.6 62 C20.4 58 19.6 54 18.4 50 C17 46 16.6 41 18 36.5 C19.4 32 23 29.6 27 29.4 C32 29.2 37 31.6 42 32.4 C47 33 52 31 56 28.6 C60 25.4 63.4 20.6 67.4 16.4 C70.6 13 74.4 11 78 11 Z";
const FAR_LEGS = "M57 58 L57.6 70 L56.6 82 L57 88 L59 94.5 L53.6 94.5 L53.6 87 L54 72 L52.6 59 Z M30 58 L28.6 66 L30 74 L29 84 L30.4 90 L32 94.5 L26.8 94.5 L26 86 L26.4 74 L24.4 66 Z";
const TAIL = "M18.6 34 C14 35 11.4 40 11 47 C10.6 55 11.6 62 9.6 70 C13 67 14.6 61 15 55 C15.4 48 16 43 17.6 40 Z";
const MANE = "M78 11 C74.4 11 70.6 13 67.4 16.4 C63.4 20.6 60 25.4 56 28.6 C60 28.4 63.6 26.6 66.4 23.4 C69.4 20 73 15.4 78 11 Z";

export function HorseDrawing() {
  return (
    <svg viewBox="0 0 100 100" className="block h-auto w-full" role="presentation" focusable="false">
      <g className="fill-soft stroke-line" strokeWidth="0.6" strokeLinejoin="round"><path d={FAR_LEGS} /></g>
      <g className="fill-card stroke-muted" strokeWidth="0.8" strokeLinejoin="round"><path d={BODY} /></g>
      <g className="fill-muted" opacity="0.55"><path d={TAIL} /><path d={MANE} /></g>
      <circle cx="84.6" cy="18.4" r="0.8" className="fill-ink" />
    </svg>
  );
}
