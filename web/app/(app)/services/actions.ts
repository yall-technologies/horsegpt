"use server";
import { revalidatePath } from "next/cache";
import { createServiceRequest } from "@/lib/data/services";

export type ServiceFormState = { error?: string; ticketNo?: number; dueAt?: string | null; fields?: Record<string, string> };

const ENTRY_FIELDS: [string, string, number][] = [
  ["event", "Event", 160], ["event_date", "Event date", 10], ["event_link", "Event or entry link", 500], ["horses", "Horse or horses", 500],
  ["rider", "Rider (first name or initials for riders under 18)", 120], ["classes", "Classes or divisions", 1000], ["notes", "Anything else", 2000],
];
const CUSTOM_FIELDS: [string, string, number][] = [
  ["org", "Organization or business", 160], ["want", "What you want", 40], ["details", "What it should do", 4000],
  ["users", "Who would use it", 500], ["when", "When you need it", 120],
];

function collect(form: FormData, spec: [string, string, number][]) {
  const fields: Record<string, string> = {};
  for (const [k, , max] of spec) fields[k] = String(form.get(k) ?? "").trim().slice(0, max);
  const body = spec.filter(([k]) => fields[k]).map(([k, label]) => `${label}: ${fields[k]}`).join("\n");
  return { fields, body };
}

export async function requestEntryService(_: ServiceFormState, form: FormData): Promise<ServiceFormState> {
  const { fields, body } = collect(form, ENTRY_FIELDS);
  if (!fields.event) return { error: "Which event do you want us to enter?", fields };
  if (!fields.horses) return { error: "Which horse or horses should we enter?", fields };
  if (!fields.classes) return { error: "Which classes or divisions?", fields };
  if (/\b\d{13,19}\b/.test(body.replace(/[ -]/g, ""))) return { error: "Please don't send card numbers. We never take payment in HorseGPT.", fields };
  const r = await createServiceRequest("entry_service", fields.event, body, fields);
  if (!r.ok) return { error: r.error, fields };
  revalidatePath("/services");
  return { ticketNo: r.ticketNo, dueAt: r.dueAt };
}

export async function requestCustomSoftware(_: ServiceFormState, form: FormData): Promise<ServiceFormState> {
  const { fields, body } = collect(form, CUSTOM_FIELDS);
  if (!fields.org) return { error: "Tell us the organization or business name.", fields };
  if ((fields.details ?? "").length < 20) return { error: "Tell us in a sentence or two what it should do.", fields };
  const r = await createServiceRequest("custom_software", fields.org, body, fields);
  if (!r.ok) return { error: r.error, fields };
  revalidatePath("/services");
  return { ticketNo: r.ticketNo, dueAt: r.dueAt };
}
