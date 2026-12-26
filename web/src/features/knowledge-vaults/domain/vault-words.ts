// Pure pieces for knowledge vaults: who can see what, names for documents, page numbers for passages, and the list's groups.

/** Said under every vault form, so nobody adds words without knowing who can read them. */
export const WHO_SEES = {
  private: "Only you, your team if you pick one, and HorseGPT editors can open it.",
  public: "Every member can open it, search it and read every document in it.",
} as const;

export function whoCanSee(visibility: string, teamName: string | null): string {
  if (visibility === "public") return "Every member can read what is in this vault.";
  return teamName ? `Only the owner, ${teamName} and HorseGPT editors can read this vault.` : "Only the owner and HorseGPT editors can read this vault.";
}

type Grouped<T> = { mine: T[]; team: T[]; open: T[]; other: T[]; away: T[] };

/** The list in the order a member looks: their own, their teams', open to all, then what only an editor sees; put-away ones apart. */
export function groupVaults<T extends { mine: boolean | null; status: string; visibility: string; team_id: string | null }>(vaults: T[], teams: string[]): Grouped<T> {
  const out: Grouped<T> = { mine: [], team: [], open: [], other: [], away: [] };
  for (const v of vaults) {
    const group = v.status !== "active" ? "away" : v.mine ? "mine" : v.team_id && teams.includes(v.team_id) ? "team" : v.visibility === "public" ? "open" : "other";
    out[group].push(v);
  }
  return out;
}

const NAME_MAX = 200;

/** A name for a document nobody named: the file's or the address's last piece, without its ending. */
export function docName(typed: string, from: string): string {
  if (typed) return typed;
  const last = from.split(/[?#]/)[0]!.split("/").filter(Boolean).pop() ?? "";
  let plain = last;
  try { plain = decodeURIComponent(last); } catch { /* a stray % stays as typed */ }
  const name = plain.replace(/\.(pdf|txt)$/i, "").replace(/[_-]+/g, " ").trim().slice(0, NAME_MAX);
  return name.length > 1 ? name : "Document";
}

/** The book reader speaks to an admin adding rulebooks; a member gets the same refusal about their own file. */
export function memberReadError(message: string): string {
  return message
    .replace("Open the book yourself", "Open the file yourself")
    .replace(", the limit in Settings", "")
    .replace(", or allow more seconds in Settings", ", or use a shorter file")
    .replace("Put the key in the key box, not in the address.", "Use an address with no name or password in it.");
}

const PROBE = 40;
const flat = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Adds the page each passage starts on. A passage that can't be found gets no page rather than a guess. */
export function withPages<T extends { body: string }>(parts: T[], pages: string[] | undefined): (T & { page: number | null })[] {
  if (!pages?.length) return parts.map((p) => ({ ...p, page: null }));
  const starts: number[] = [];
  let all = "";
  for (const page of pages) { starts.push(all.length); all += flat(page); }
  let from = 0;
  return parts.map((part) => {
    const at = all.indexOf(flat(part.body).slice(0, PROBE), from);
    if (at < 0) return { ...part, page: null };
    from = at;
    return { ...part, page: starts.findLastIndex((s) => s <= at) + 1 };
  });
}

/** A PDF link that opens on the passage's page. */
export const pageLink = (url: string, page: number | null) => (page && !url.includes("#") ? `${url}#page=${page}` : url);
