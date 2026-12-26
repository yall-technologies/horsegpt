const ADDRESS = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/;
const LONGEST = 253;
/** The name whose public records hold the key that proves the address is the owner's. */
export const proofName = (domain: string): string => `_horsegpt.${domain}`;

/** "https://www.Your-Ranch.com/about" typed any way becomes "your-ranch.com". Nothing when it isn't a web address. */
export function ownAddress(typed: string): string | null {
  const name = typed.trim().toLowerCase().replace(/^https?:\/\//, "").split("/", 1)[0]?.replace(/^www\./, "") ?? "";
  return name.length <= LONGEST && ADDRESS.test(name) ? name : null;
}

/** Where a visitor at an owner's own address goes: the website itself, or horsegpt.com for everything else. */
export function ownAddressStep(slug: string | null, path: string): { show: string } | { go: string } | null {
  if (!slug || path.startsWith("/api/")) return null;
  return path === "/" ? { show: `/sites/${slug}` } : { go: `https://horsegpt.com${path}` };
}
