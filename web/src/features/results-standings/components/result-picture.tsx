import type { PictureFacts } from "../domain/picture";

// Drawn as an image, so it takes plain styles and every box says it is a flex box. Colors are the Quiet Barn ones.
const TEAL = "#0B6E66";
const GOLD = "#F2C14E";
const CREAM = "#F8F4EA";
const INK = "#14201F";
const MUTED = "#45504E";
const LONG_NAME = 26;
const NAME_SIZE = { short: 96, long: 72 };

/** One run, horse, rider or show as a square picture to share. */
export function ResultPicture({ facts }: { facts: PictureFacts }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: CREAM, color: INK, padding: 80 }}>
      <div style={{ display: "flex", alignItems: "center", fontSize: 44, color: TEAL }}>HorseGPT</div>
      <div style={{ display: "flex", width: 160, height: 10, marginTop: 24, background: GOLD }} />
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
        <div style={{ display: "flex", fontSize: 60, color: TEAL }}>{facts.top}</div>
        <div style={{ display: "flex", marginTop: 12, fontSize: NAME_SIZE[facts.name.length > LONG_NAME ? "long" : "short"], lineHeight: 1.1 }}>{facts.name}</div>
        {facts.lines.map((l, i) => <div key={i} style={{ display: "flex", marginTop: 20, fontSize: 40, lineHeight: 1.25, color: i ? MUTED : INK }}>{l}</div>)}
      </div>
      {facts.figures.length > 0 && (
        <div style={{ display: "flex", borderTop: `3px solid ${TEAL}`, paddingTop: 36 }}>
          {facts.figures.map(([k, v]) => (
            <div key={k} style={{ display: "flex", flexDirection: "column", flexGrow: 1 }}>
              <div style={{ display: "flex", fontSize: 30, color: MUTED }}>{k}</div>
              <div style={{ display: "flex", fontSize: 64 }}>{v}</div>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "flex", marginTop: 40, fontSize: 28, color: MUTED }}>Source: {facts.source}</div>
    </div>
  );
}
