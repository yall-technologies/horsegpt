// Which address and model count as our own computer. Only what Admin named counts (settings ai_own_hosts and
// ai_own_models); anything else is cloud, whatever the account says. Pure, so it is unit tested.
const KNOWN_CLOUD = /(^|\.)(ollama\.com|openai\.com|anthropic\.com|googleapis\.com)$/;
const CLOUD_MODEL = /[-:]cloud$/i; // Ollama passes a model with this ending on to its cloud service
const ODD = /[?#%\\@\s]/;

const named = (list: string) => list.toLowerCase().split(/[\s,]+/).filter(Boolean);

/** The computer's name in an address, or null for an address that isn't plainly one computer. */
export function hostOf(address: string): string | null {
  if (ODD.test(address) || !URL.canParse(address)) return null;
  const { protocol, hostname } = new URL(address);
  return protocol === "https:" ? hostname.replace(/\.+$/, "") || null : null;
}

/** False for a known AI company's address, or one written so its computer isn't plain. */
export function couldBeOwn(address: string): boolean {
  const host = hostOf(address);
  return host !== null && !KNOWN_CLOUD.test(host);
}

export const isOwnHost = (address: string, ownHosts: string): boolean =>
  couldBeOwn(address) && named(ownHosts).includes(hostOf(address) ?? "");

export const isOwnModel = (model: string, ownModels: string): boolean =>
  !CLOUD_MODEL.test(model) && named(ownModels).includes(model.toLowerCase());
