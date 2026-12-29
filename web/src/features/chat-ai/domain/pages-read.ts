// The pages every web search of one answer read, with the id each was saved under.
export type PageRead = { title: string; url: string; text: string; date?: string };
export type ReadPages = { hits: PageRead[]; ids: Map<string, string> };

/** All of them as one list, each page once, so facts are learned in one go. */
export function allPages(read: readonly ReadPages[]): ReadPages {
  const hits = new Map(read.flatMap((r) => r.hits).map((h) => [h.url, h]));
  return { hits: [...hits.values()], ids: new Map(read.flatMap((r) => [...r.ids])) };
}
