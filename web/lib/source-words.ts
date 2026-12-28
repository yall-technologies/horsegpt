// A source's name as members read it. Some sources were filed with our own note on where a copy is kept; that note is for us, not for the page.
const OUR_NOTE = /\s*\([^()]*(?:-backend\b|\braw\.)[^()]*\)/gi;

export const sourceWords = (label: string | null) => label?.replace(OUR_NOTE, "").trim() || null;
