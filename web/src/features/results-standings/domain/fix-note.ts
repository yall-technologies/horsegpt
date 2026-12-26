// What an association says about fixing its own results, as Admin wrote it: "nrha.com = words | other.org = words".
const hostOf = (url: string | null) => { try { return url ? new URL(url).hostname.replace(/^www\./, "") : null; } catch { return null; } };

export function fixNote(setting: string, sourceUrl: string | null): string | null {
  const host = hostOf(sourceUrl);
  if (!host) return null;
  for (const item of setting.split("|")) {
    const at = item.indexOf("=");
    const site = item.slice(0, Math.max(at, 0)).trim().toLowerCase();
    if (site && (host === site || host.endsWith(`.${site}`))) return item.slice(at + 1).trim() || null;
  }
  return null;
}
