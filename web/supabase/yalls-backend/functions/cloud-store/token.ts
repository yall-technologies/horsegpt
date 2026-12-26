// Reads the short-lived pass GitHub signs for a running job (OpenID Connect), so no key is saved anywhere for this.
import type { Folder } from "./folders.ts";

const ISSUER = "https://token.actions.githubusercontent.com";
const LEEWAY_SECONDS = 30; // two clocks are never exactly the same
const MS = 1000;
const ALGORITHM = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;

export const AUDIENCE = "horsegpt-cloud-store";
export type Claims = Record<string, unknown>;
type Key = JsonWebKey & { kid?: string };
export type KeySource = () => Promise<Key[]>;

export class Refused extends Error {}

export const githubKeys: KeySource = async () => {
  const res = await fetch(`${ISSUER}/.well-known/jwks`);
  if (!res.ok) throw new Error(`GitHub's keys: ${res.status}`);
  return ((await res.json()) as { keys: Key[] }).keys;
};

function bytes(part: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(part.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
}

function json(part: string): Claims {
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes(part)));
    if (typeof value === "object" && value !== null) return value as Claims;
  } catch {
    // falls through: it is refused either way
  }
  throw new Refused("the pass can't be read");
}

/** The claims of a pass that GitHub signed for us and that is still good. Anything else is refused. */
export async function readPass(pass: string, keys: KeySource, now = Date.now()): Promise<Claims> {
  const [head, body, signature, ...rest] = pass.split(".");
  if (!head || !body || !signature || rest.length > 0) throw new Refused("no pass");
  const { alg, kid } = json(head);
  if (alg !== "RS256") throw new Refused("the pass is signed another way");
  const jwk = (await keys()).find((k) => k.kid === kid && k.kty === "RSA");
  if (!jwk) throw new Refused("the pass is signed with an unknown key");
  const key = await crypto.subtle.importKey("jwk", jwk, ALGORITHM, false, ["verify"]);
  let good = false;
  try {
    good = await crypto.subtle.verify(ALGORITHM, key, bytes(signature), new TextEncoder().encode(`${head}.${body}`));
  } catch {
    good = false;
  }
  if (!good) throw new Refused("the pass is not signed by GitHub");
  const claims = json(body);
  const seconds = now / MS;
  if (claims.iss !== ISSUER || claims.aud !== AUDIENCE) throw new Refused("the pass is for something else");
  if (typeof claims.exp !== "number" || claims.exp + LEEWAY_SECONDS < seconds) throw new Refused("the pass is too old");
  if (typeof claims.nbf === "number" && claims.nbf - LEEWAY_SECONDS > seconds) throw new Refused("the pass is too new");
  return claims;
}

/** Only main's own copy of a named workflow, running in the folder's environment. */
export function mayUse(claims: Claims, folder: Folder, repo: { id: string; name: string; ref: string }): boolean {
  const files = folder.workflows.map((file) => `${repo.name}/.github/workflows/${file}@${repo.ref}`);
  return claims.repository_id === repo.id && claims.ref === repo.ref && claims.environment === folder.environment
    && typeof claims.job_workflow_ref === "string" && files.includes(claims.job_workflow_ref);
}
