// Sample answers of status_board() and admin_status_post() for the dev stand-in: made-up problems.
const day = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const NOTICES = [
  { id: "7a000000-0000-4000-8000-000000000001", title: "Chat answers are slow", parts: ["AI chat"], started_at: day(0.1), fixed_at: null, updates: [{ state: "looking", body: "Answers take over a minute. We are on it.", at: day(0.1) }] },
  { id: "7a000000-0000-4000-8000-000000000002", title: "Photos would not upload", parts: ["Photos and files"], started_at: day(9), fixed_at: day(8.9), updates: [{ state: "fixed", body: "Uploads work again.", at: day(8.9) }, { state: "looking", body: "Some photos stop halfway.", at: day(9) }] },
];
export function rpcStatus(name) {
  if (name === "status_board") return { parts: ["Website", "Sign-in", "AI chat", "Photos and files", "Messages"], days: 90, notices: NOTICES };
  return name === "admin_status_post" ? NOTICES[0].id : undefined;
}
