// Validates an AI account address an admin adds in the back end before any server fetch (custom endpoints).
// https only, no user:pass@, no blocked host names, and EVERY address the name resolves to must be public.
// Callers must fetch the returned URL right away (a later re-resolve could change: keep calls short-lived).
import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isBlockedAddress } from "./blocked-ip";

export type EndpointCheck = { ok: true; url: URL } | { ok: false; reason: string };

const BLOCKED_NAMES = /(^|\.)(localhost|local|internal|localdomain|home\.arpa)$|^metadata(\.google\.internal)?$/i;

export async function checkEndpoint(raw: string): Promise<EndpointCheck> {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { return { ok: false, reason: "That isn't a web address." }; }
  if (url.protocol !== "https:") return { ok: false, reason: "The address must start with https://" };
  if (url.username || url.password) return { ok: false, reason: "Put the key in the key box, not in the address." };
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (BLOCKED_NAMES.test(host)) return { ok: false, reason: "That address points inside a private network." };
  if (isIP(host)) return isBlockedAddress(host) ? { ok: false, reason: "That address points inside a private network." } : { ok: true, url };
  let found: { address: string }[];
  try { found = await lookup(host, { all: true, verbatim: true }); } catch { return { ok: false, reason: "That address can't be found." }; }
  if (found.length === 0 || found.some((a) => isBlockedAddress(a.address))) {
    return { ok: false, reason: "That address points inside a private network." };
  }
  return { ok: true, url };
}
