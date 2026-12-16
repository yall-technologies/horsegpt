// Text for "Listen": turns markdown (lessons, help text, chat answers) into short sentences the browser's
// speech voice reads well. Long single utterances stop early in some browsers, so we read in chunks.

export function plainForSpeech(md: string): string {
  return md
    .replace(/<<follow-ups>>[\s\S]*$/i, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\((?:[^)]*)\)/g, "$1")
    .replace(/\[\d+\]/g, "")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/[*_`~>|]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/°F/g, " degrees Fahrenheit").replace(/°C/g, " degrees Celsius")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/** Sentences of at most `max` characters (a very long sentence is split at commas, then spaces). */
export function speechChunks(md: string, max = 220): string[] {
  const text = plainForSpeech(md);
  const out: string[] = [];
  for (const line of text.split("\n")) {
    // A sentence ends at . ! or ? followed by a space (so "101.5" stays whole).
    const sentences = line.split(/(?<=[.!?]["')\]]*)\s+/);
    for (let s of sentences) {
      s = s.trim();
      if (!s) continue;
      if (/[A-Za-z0-9]$/.test(s)) s += ".";
      while (s.length > max) {
        let cut = s.lastIndexOf(", ", max);
        if (cut < max / 3) cut = s.lastIndexOf(" ", max);
        if (cut < 1) cut = max;
        out.push(s.slice(0, cut + 1).trim());
        s = s.slice(cut + 1).trim();
      }
      if (s) out.push(s);
    }
  }
  return out;
}

export const SPEEDS = [0.75, 1, 1.25, 1.5] as const;
