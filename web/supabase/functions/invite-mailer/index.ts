// HorseGPT invite-mailer edge function (Deno, Supabase Edge Runtime).
//
// Sends invite emails from HorseGPT through Resend (INV-04, INV-06, INV-16).
//   POST {"action": "send", "invite_id": "..."} with the member's own Supabase JWT:
//       emails an invite the member made (checked with the member's own my_invites()), then marks it sent.
//   POST {"action": "share", "code": "<share link code>", "email": "...", "turnstile_token": "..."} (signed out):
//       after a Cloudflare Turnstile bot check, makes a one-time invite tied to that email, credited to the member
//       who shared the link (horsegpt.service_share_invite), and emails it. The answer is the same whether or not
//       the email already has an account, so the page never tells anyone that.
//
// Secrets come only from the environment (Deno.env): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
// (set by Supabase), RESEND_API_KEY, INVITE_FROM (e.g. "HorseGPT <invites@updates.horsegpt.com>"),
// APP_URL (e.g. https://horsegpt.com), TURNSTILE_SECRET.
// Deploy: supabase functions deploy invite-mailer --no-verify-jwt   (the "send" action checks the JWT itself)

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};

// Give up on a service that has not answered by then, so this function never hangs.
const ANSWER_WAIT_MS = 10_000;

type Json = Record<string, unknown>;

function reply(status: number, body: Json): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`missing setting ${name}`);
  return v;
}

async function rpc(fn: string, args: Json, userJwt?: string): Promise<unknown> {
  const apikey = userJwt ? env("SUPABASE_ANON_KEY") : env("SUPABASE_SERVICE_ROLE_KEY");
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey, authorization: `Bearer ${userJwt ?? apikey}`, "content-type": "application/json",
      "content-profile": "horsegpt", "accept-profile": "horsegpt",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(ANSWER_WAIT_MS),
  });
  if (!res.ok) throw new Error(`rpc ${fn} failed: ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

async function sendInviteEmail(inviteId: string): Promise<void> {
  const rows = (await rpc("service_invite_for_mail", { p_id: inviteId })) as Array<Json>;
  const m = rows?.[0];
  if (!m || m.status !== "ok") throw new Error("invite is not live");
  const link = `${env("APP_URL")}/join/${encodeURIComponent(String(m.code))}`;
  const who = esc(String(m.inviter_name));
  const note = m.note ? `<p>"${esc(String(m.note))}"</p>` : "";
  const team = m.team_page ? ` to join ${esc(String(m.team_page))}` : "";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env("RESEND_API_KEY")}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: env("INVITE_FROM"),
      to: [String(m.email)],
      subject: `${m.inviter_name} invited you to HorseGPT`,
      html: `<p>${who} invited you to HorseGPT${team}.</p>${note}` +
        `<p><a href="${esc(link)}">Accept your invite</a></p>` +
        `<p>This invite works once, only for this email address. HorseGPT is invite-only.</p>`,
    }),
    signal: AbortSignal.timeout(ANSWER_WAIT_MS),
  });
  if (!res.ok) throw new Error(`email failed: ${res.status}`);
  await rpc("service_mark_invite_sent", { p_id: inviteId });
}

async function turnstileOk(token: string, ip: string | null): Promise<boolean> {
  const form = new URLSearchParams({ secret: env("TURNSTILE_SECRET"), response: token });
  if (ip) form.set("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form, signal: AbortSignal.timeout(ANSWER_WAIT_MS) });
  const body = (await res.json()) as Json;
  return body.success === true;
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return reply(405, { error: "POST only" });
    const input = (await req.json()) as Json;
    if (input.action === "send") {
      const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
      if (!jwt) return reply(401, { error: "sign in first" });
      const mine = (await rpc("my_invites", {}, jwt)) as Array<Json>;
      const inv = mine?.find((i) => i.id === input.invite_id);
      if (!inv || inv.status !== "ok") return reply(404, { error: "invite not found or no longer works" });
      await sendInviteEmail(String(inv.id));
      return reply(200, { ok: true });
    }
    if (input.action === "share") {
      const token = String(input.turnstile_token ?? "");
      if (!token || !(await turnstileOk(token, req.headers.get("cf-connecting-ip")))) return reply(400, { error: "bot check failed" });
      const rows = (await rpc("service_share_invite", { p_code: String(input.code ?? ""), p_email: String(input.email ?? "") })) as Array<Json>;
      const r = rows?.[0];
      if (r?.status === "bad_email") return reply(400, { error: "type a valid email" });
      if (r?.status === "ok" && r.invite_id) await sendInviteEmail(String(r.invite_id));
      // same answer for ok / already a member / unknown link / daily limit
      return reply(200, { ok: true, message: "If this link is active, an invite is on its way to that email." });
    }
    return reply(400, { error: "unknown action" });
  } catch (e) {
    return reply(500, { error: e instanceof Error ? e.message : "failed" });
  }
});
