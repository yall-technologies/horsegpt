import Link from "next/link";
import { myCircles, circleMates } from "./circles-data";
import { CIRCLE_PREVIEW } from "../config/caps";

// SO-05: "Your circles": people you're connected to by a shared record, each saying why.
export async function MyCircles() {
  const circles = await myCircles();
  if (circles.state !== "ok" || circles.rows.length === 0) return null;
  const mates = await Promise.all(circles.rows.map((c) => circleMates(c.circle_kind, c.circle_id, CIRCLE_PREVIEW)));
  return (
    <section aria-labelledby="circles-h" className="mt-4 grid gap-3">
      <h2 id="circles-h" className="text-[18px]">Your circles</h2>
      {circles.rows.map((c, i) => (
        <div key={`${c.circle_kind}-${c.circle_id}`} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
          <p className="font-semibold">{c.name ?? "Program"} <span className="num text-muted">· {c.members} {c.members === 1 ? "member" : "members"}</span></p>
          {c.why && <p className="text-[14.5px] text-muted">{c.why}</p>}
          <ul className="flex flex-wrap gap-2" aria-label={`People in ${c.name ?? "this program"}`}>
            {(mates[i]?.rows ?? []).map((m) => (
              <li key={m.user_id}>{m.handle ? <Link href={`/members/${m.handle}`} className="inline-flex min-h-11 items-center rounded-full border border-line px-3 font-semibold no-underline">{m.name ?? "Member"}</Link>
                : <span className="inline-flex min-h-11 items-center rounded-full border border-line px-3">{m.name ?? "Member"}</span>}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
