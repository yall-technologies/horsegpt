const PLACE = /\{\{(\w+)\}\}/g;

/** The {{places}} the app fills in, each once, in a steady order. The database refuses a save that drops or adds one. */
export const placesIn = (text: string): string[] => [...new Set([...text.matchAll(PLACE)].map((m) => m[1]!))].sort();
