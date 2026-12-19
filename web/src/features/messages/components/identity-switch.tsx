import Link from "next/link";
import { pagesIOwn } from "../services/pages-i-own";

// Switch between my own messages and each page I run (its inbox), one tap (BarnLine B-065).
export async function IdentitySwitch() {
  const pages = await pagesIOwn();
  if (pages.length === 0) return null;
  return (
    <nav aria-label="Messages as" className="flex flex-wrap items-center gap-2 pb-2 text-[14.5px]">
      <span className="font-semibold">Messages as:</span>
      <span aria-current="page" className="inline-flex min-h-11 items-center rounded-full border border-teal bg-soft px-3 font-semibold">Me</span>
      {pages.map((p) => <Link key={p.id} href={`/messages/p/${p.id}?tab=inbox`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-card px-3 font-semibold">{p.name}</Link>)}
    </nav>
  );
}
