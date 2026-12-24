// Sample answers of the waitlist functions for the dev stand-in: made-up people.
const ROW = { id: "3a000000-0000-4000-8000-000000000001", contact: "rider@example.com", status: "waiting", created_at: "2026-12-20T15:00:00Z", total: 1 };
export function rpcWaitlist(name, body) {
  if (name === "admin_waitlist") return { code: 200, body: body.p_status === "waiting" ? [ROW] : [] };
  if (name === "admin_waitlist_set") return { code: 204, body: null };
  if (name !== "save_waitlist_lead") return undefined;
  return /@.+\./.test(body.p_contact) ? { code: 200, body: body.p_house } : { code: 400, body: { code: "22023", message: "contact required", details: null, hint: null } };
}
