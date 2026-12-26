export const PAPERS = { stuck: 50, forms: 200, kinds: 200 } as const;
// The same limits the database has for a kind of paper.
export const PAPER_FORM = { nameMin: 2, name: 120, lines: 80, code: 120, words: 120 } as const;
export const BYTES = { kb: 1024, mb: 1048576 } as const;
