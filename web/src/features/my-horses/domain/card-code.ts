const SAFE: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const safe = (text: string) => text.replace(/[&<>"]/g, (c) => SAFE[c] ?? c);

/** What the owner pastes into their own website: the card's picture, opening the card. No script runs on their page. */
export const cardCode = (page: string, name: string): string => `<a href="${safe(page)}"><img src="${safe(page)}/picture" alt="${safe(name)}" width="600" height="315"></a>`;
