import "server-only";
import { db } from "@core/data/db";
import { loadRows, isMissing, type Loaded } from "@core/data/safe";

// "HorseGPT for your business" enquiries. Table horsegpt.business_enquiries and function business_enquiry_create()
// (migration 20261216340000); the function also opens a support ticket.

export type Enquiry = {
  id: string; org_name: string; org_type: string; wants: string[]; size: string | null; message: string; status: string;
  support_ticket_id: string | null; admin_note: string | null; created_at: string;
};
export type Saved = { ok: true; id: string } | { ok: false; error: string };

export const ORG_TYPES = [["association", "Association"], ["show_producer", "Show or event producer"], ["breed_registry", "Breed registry"],
  ["club", "Club or 4-H group"], ["other", "Something else"]] as const;
export const WANTS = [["branded_app", "HorseGPT with your name and colors"], ["member_records", "Member and horse records"],
  ["entries_results", "Entries, draws and results"], ["registry_lookup", "Registry or pedigree lookup"], ["custom_helper", "A helper that knows your rulebook"],
  ["data_import", "Bring in your old records"], ["other", "Something else"]] as const;
export const SIZES = [["under_100", "Under 100 members"], ["100_1000", "100 to 1,000"], ["1000_10000", "1,000 to 10,000"], ["over_10000", "Over 10,000"]] as const;
export const STATUSES = [["new", "New"], ["talking", "Talking"], ["closed", "Closed"]] as const;

const COLS = "id,org_name,org_type,wants,size,message,status,support_ticket_id,admin_note,created_at";

export async function createEnquiry(e: { org: string; type: string; wants: string[]; size: string | null; message: string }): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("business_enquiry_create", { p_org: e.org, p_type: e.type, p_wants: e.wants, p_size: e.size ?? "", p_message: e.message });
  if (error || !data) {
    console.error("[business] create:", error?.message ?? error);
    if (isMissing(error)) return { ok: false, error: "Enquiries aren't switched on yet. Please email support@horsegpt.com instead." };
    if (/HG_LIMIT/.test(error?.message ?? "")) return { ok: false, error: "You've sent all the questions you can today. Please email support@horsegpt.com." };
    return { ok: false, error: "That didn't send. Check your signal and try again." };
  }
  return { ok: true, id: String(data) };
}

export async function myEnquiries(): Promise<Loaded<Enquiry>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<Enquiry>(sb.from("business_enquiries").select(COLS).eq("user_id", userId).order("created_at", { ascending: false }).limit(50));
}

/** Admin: every enquiry (row security lets only admins see other members' enquiries). */
export async function allEnquiries(status?: string | null): Promise<Loaded<Enquiry>> {
  const { sb } = await db();
  let q = sb.from("business_enquiries").select(COLS);
  if (status) q = q.eq("status", status);
  return loadRows<Enquiry>(q.order("created_at", { ascending: false }).limit(500));
}

export async function setEnquiryStatus(id: string, status: string, note: string | null): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.from("business_enquiries").update({ status, admin_note: note }).eq("id", id).select("id");
  if (error) { console.error("[business] status:", error.message); return { ok: false, error: "That didn't save. Try again." }; }
  if (!data?.length) return { ok: false, error: "Only admins can change this." };
  return { ok: true, id };
}
