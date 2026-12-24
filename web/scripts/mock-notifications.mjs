// Dev-only sample notifications for mock-supabase.mjs: three comments on one post, two new followers, one reminder.
const POST = "80000000-0000-4000-8000-000000000005";
const ago = (hours) => new Date(Date.now() - hours * 3600_000).toISOString();
const row = (n, over) => ({ id: `81000000-0000-4000-8000-${String(n).padStart(12, "0")}`, body: null, link: null, actor_name: null, actor_member_no: null, read_at: null, ...over });
const comment = (n, actor_name, body, hours) => row(n, { category: "comments", kind: "new_comment", title: "New comment on your post", body, link: `/posts/${POST}`, actor_name, created_at: ago(hours) });
const follow = (n, actor_name, no, hours) => row(n, { category: "follows", kind: "new_follower", title: "You have a new follower", link: `/members/${no}`, actor_name, actor_member_no: no, created_at: ago(hours) });

const LIST = [
  comment(1, "Jordan Sample", "Great job on the foaling.", 0.5),
  comment(2, "Taylor Sample", "What a nice foal.", 0.7),
  comment(3, "Dana Sample", "Congrats!", 0.9),
  follow(4, "Taylor Sample", 2106, 8),
  follow(5, "Jordan Sample", 2103, 9),
  row(6, { category: "reminders", kind: "reminder", title: "Farrier today", link: "/calendar", created_at: ago(10), read_at: ago(9) }),
];

// True when this request was for the notifications list.
export function notificationsRoute(url, send, res) {
  if (!url.pathname.endsWith("/rpc/social_notifications")) return false;
  send(res, 200, LIST);
  return true;
}
