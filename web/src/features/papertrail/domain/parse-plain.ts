export type PaperField = { key: string; value: string; page: number; box: string; quote: string };

const KEYS = ["registered name", "barn name", "foal date", "sire", "dam", "owner", "reg"] as const;

export function parsePlainPaper(text: string, page = 1): PaperField[] {
  const fields: PaperField[] = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    for (const key of KEYS) {
      const prefix = `${key}:`;
      if (trimmed.toLowerCase().startsWith(prefix)) {
        const value = trimmed.slice(prefix.length).trim();
        fields.push({ key: key.replace(" ", "_"), value, page, box: key, quote: trimmed });
      }
    }
  }
  return fields;
}

export function needsAiFallback(text: string, minChars: number): boolean {
  return text.replace(/\s+/g, "").length < minChars;
}
