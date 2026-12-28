// Reads one public web page a member typed the address of. https only. Every address the name resolves to is
// checked at the moment of connecting, so a name can't point somewhere public first and inside a network later.
// Each redirect is checked again. No cookies or keys are ever sent.
import "server-only";
import { lookup, type LookupAddress } from "node:dns";
import type { IncomingMessage } from "node:http";
import { request } from "node:https";
import type { LookupFunction } from "node:net";
import { isBlockedAddress } from "./blocked-ip";
import { checkEndpoint } from "./check-endpoint";

export type PublicPage = { ok: true; html: string; url: string } | { ok: false; reason: string };

const HOPS_MAX = 4, WAIT_MS = 10_000, BYTES_MAX = 2_000_000;
const REDIRECT_FROM = 300, REDIRECT_TO = 399, OK = 200;
const STATUS_WORDS = "That page didn't open. Check the address in your browser.";
const refuse = (reason: string): PublicPage => ({ ok: false, reason });

const guarded: LookupFunction = (host, options, done) => {
  lookup(host, { ...options, all: true }, (err, found: LookupAddress[]) => {
    const first = found?.[0];
    if (err || !first) return done(err ?? new Error("not found"), "", 0);
    if (found.some((a) => isBlockedAddress(a.address))) return done(new Error("private address"), "", 0);
    if (options.all) return done(null, found);
    done(null, first.address, first.family);
  });
};

const open = (url: URL, signal: AbortSignal) => new Promise<IncomingMessage>((yes, no) => {
  request(url, { lookup: guarded, signal, agent: false, headers: { "user-agent": "HorseGPT page reader", accept: "text/html", "accept-encoding": "identity" } }, yes).on("error", no).end();
});

async function readUpTo(reply: IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of reply as AsyncIterable<Buffer>) {
    parts.push(part);
    size += part.length;
    if (size >= BYTES_MAX) break;
  }
  return Buffer.concat(parts).subarray(0, BYTES_MAX).toString("utf8");
}

export async function fetchPublicPage(raw: string): Promise<PublicPage> {
  const typed = raw.trim();
  let next = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed.replace(/^http:/i, "https:") : `https://${typed}`;
  const signal = AbortSignal.timeout(WAIT_MS);
  try {
    for (let hop = 0; hop < HOPS_MAX; hop++) {
      const checked = await checkEndpoint(next);
      if (!checked.ok) return refuse(checked.reason);
      if (checked.url.port) return refuse("Type the address without a port number.");
      const reply = await open(checked.url, signal), status = reply.statusCode ?? 0;
      if (status >= REDIRECT_FROM && status <= REDIRECT_TO && reply.headers.location) {
        reply.destroy();
        next = new URL(reply.headers.location, checked.url).href.replace(/^http:/i, "https:");
        continue;
      }
      if (status !== OK || !/text\/html|application\/xhtml/i.test(reply.headers["content-type"] ?? "")) {
        reply.destroy();
        return refuse(status === OK ? "That address isn't a web page. Type the address of a page with words on it." : STATUS_WORDS);
      }
      return { ok: true, html: await readUpTo(reply), url: checked.url.href };
    }
    return refuse(STATUS_WORDS);
  } catch (e) {
    console.error("fetchPublicPage", e instanceof Error ? e.message : e);
    return refuse(STATUS_WORDS);
  }
}
