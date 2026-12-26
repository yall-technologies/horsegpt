import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";

const HASH_HEX = 64;

export async function requestIpHash(): Promise<string | null> {
  const salt = process.env.CRM_IP_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!salt) return null;
  const h = await headers();
  const forwarded = h.get("x-forwarded-for") ?? "";
  const real = h.get("x-real-ip") ?? "";
  const ip = (forwarded.split(",")[0] || real).trim();
  if (!ip) return null;
  const digest = createHash("sha256").update(`${salt}:${ip}`).digest("hex");
  return digest.length === HASH_HEX ? digest : null;
}
