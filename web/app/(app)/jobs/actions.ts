"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { CONTACT_IN_TEXT, isJobKind } from "@/components/jobs/kinds";
import { isState } from "@core/config/states";
import { REPORT_REASONS } from "@features/trust-safety";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type JobFormState = { error?: string; done?: boolean; fields?: Record<string, string> };

export async function createJob(_: JobFormState, form: FormData): Promise<JobFormState> {
  const f = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  const fields = {
    title: f("title", 120), kind: f("kind", 30), discipline: f("discipline", 60), city: f("city", 80), state: f("state", 2).toUpperCase(),
    pay_text: f("pay_text", 120), description: f("description", 4000), expires_on: f("expires_on", 10), profile_id: f("profile_id", 36),
    housing: form.get("housing") === "on" ? "on" : "",
  };
  const back = (error: string): JobFormState => ({ error, fields });
  if (fields.title.length < 3) return back("Give the job a short title.");
  if (!isJobKind(fields.kind)) return back("Pick what kind of job it is.");
  if (fields.description.length < 20) return back("Describe the job in at least a sentence or two.");
  if (fields.state && !isState(fields.state)) return back("Pick a state from the list.");
  if (CONTACT_IN_TEXT.test(`${fields.title} ${fields.description} ${fields.pay_text}`)) {
    return back("Take out phone numbers and emails. People answer your post by HorseGPT message, so you stay private.");
  }
  if (form.get("adult") !== "on") return back("Confirm the job is only for people 18 or older.");
  const exp = /^\d{4}-\d{2}-\d{2}$/.test(fields.expires_on) ? fields.expires_on : null;
  const sb = await supabaseServer();
  const { data, error } = await sb.from("job_posts").insert({
    title: fields.title, kind: fields.kind, discipline: fields.discipline || null, city: fields.city || null, state: fields.state || null,
    pay_text: fields.pay_text || null, description: fields.description, housing: fields.housing === "on",
    profile_id: UUID.test(fields.profile_id) ? fields.profile_id : null, ...(exp ? { expires_on: exp } : {}),
  }).select("id").maybeSingle();
  if (error || !data) {
    const m = error?.message ?? "";
    if (m.includes("HG_ADULTS_ONLY")) return back("Job posts are for members 18 or older.");
    if (m.includes("HG_NO_CONTACT")) return back("Take out phone numbers and emails. People answer by HorseGPT message.");
    if (m.includes("HG_JOB_EXPIRY")) return back("Pick an end date between today and 90 days from now.");
    if (m.includes("HG_JOB_LIMIT")) return back("You've posted all the jobs you can today. You can post more tomorrow.");
    if (m.includes("HG_NOT_YOUR_PAGE")) return back("Pick one of your own pages, or none.");
    if (/does not exist|schema cache/i.test(m)) return back("The jobs board isn't switched on yet. Nothing was posted.");
    return back("The post didn't save. Your words are still here. Try again.");
  }
  revalidatePath("/jobs");
  redirect(`/jobs/${data.id}?posted=1`);
}

export type ContactState = { error?: string };
export async function contactJob(_: ContactState, form: FormData): Promise<ContactState> {
  const job = String(form.get("job") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, 3000);
  if (!UUID.test(job)) return { error: "Reload the page and try again." };
  if (body.length < 2) return { error: "Write a short message first." };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("job_contact", { p_job: job, p_body: body });
  if (error || !data) {
    const m = error?.message ?? "";
    if (m.includes("HG_JOB_ADULTS")) return { error: "Job posts are answered by members 18 or older." };
    if (m.includes("HG_NOT_FOUND")) return { error: "This post has closed." };
    if (m.includes("HG_DM_NOT_ALLOWED") || m.includes("HG_BLOCKED")) return { error: "You can't message this member." };
    if (m.includes("HG_MESSAGE_LIMIT")) return { error: "You've sent a lot of messages today. Try again tomorrow." };
    if (m.includes("HG_NOT_ACCEPTED")) return { error: "You've already written to this member. They need to accept your first message before you send more." };
    return { error: "Not sent. Check your signal and try again." };
  }
  revalidatePath(`/jobs/${job}`);
  redirect(`/messages/${data}`);
}

export type JobReportState = { error?: string; sent?: boolean };
export async function reportJob(_: JobReportState, form: FormData): Promise<JobReportState> {
  const job = String(form.get("id") ?? "");
  const reason = String(form.get("reason") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 1000);
  if (!UUID.test(job)) return { error: "Reload the page and try again." };
  if (!REPORT_REASONS.some(([v]) => v === reason)) return { error: "Pick a reason from the list." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("job_report", { p_job: job, p_reason: reason, p_note: note || null });
  if (error) {
    if (error.message.includes("HG_REPORT_LIMIT")) return { error: "You've sent all the reports you can today. You can send more tomorrow, or email support@horsegpt.com." };
    if (error.message.includes("HG_OWN_ITEM")) return { error: "You can't report your own post." };
    return { error: "The report didn't send. Try again." };
  }
  return { sent: true };
}

export async function setJobStatus(form: FormData) {
  const job = String(form.get("job") ?? "");
  const what = String(form.get("what") ?? "");
  if (!UUID.test(job)) return;
  const sb = await supabaseServer();
  if (what === "delete") {
    await sb.from("job_posts").delete().eq("id", job);
    revalidatePath("/jobs");
    redirect("/jobs?show=mine");
  }
  if (!["open", "filled", "closed"].includes(what)) return;
  // .select() so a refused update (not the poster) comes back as zero rows instead of a silent no-op.
  const { data, error } = await sb.from("job_posts").update({ status: what }).eq("id", job).select("id");
  revalidatePath("/jobs");
  revalidatePath(`/jobs/${job}`);
  // A redirect makes every browser (laptop included) draw the page again with the new status, instead of
  // relying on the action's refresh, which left the old buttons on screen on the laptop until a reload.
  redirect(`/jobs/${job}?done=${error || !data?.length ? "failed" : what}`);
}
