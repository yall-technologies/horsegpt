
/** Cut at a paragraph only if it keeps at least half the chunk. */
const MIN_CUT_SHARE = 0.5;


// Validates and cleans a model's answer for one file. Returns null when it doesn't fit the schema.
// ---------- Long PDFs (multi-page Equi-Stat reports) ----------

/** Cuts a long PDF's text into pieces of about `size` characters, at line breaks, so each piece is read on its own. */
export function textChunks(text: string, size = 24_000): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > size) {
    let cut = rest.lastIndexOf("\n", size);
    if (cut < size * MIN_CUT_SHARE) cut = size;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}
