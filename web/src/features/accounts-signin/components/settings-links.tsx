import Link from "next/link";
import { amIUnder18 } from "../services/am-i-under-18";
import { HELPERS_PATH, SECURITY_PATH } from "../domain/account-care";
import { MY_PARENT_PATH, PARENT_PATH } from "../domain/parent-links";

const LINKS = [
  { href: "/account", title: "Your profile", body: "Your name, photo, language and look." },
  { href: SECURITY_PATH, title: "Sign-in and security", body: "Your email, password and signed-in devices." },
  { href: HELPERS_PATH, title: "Page helpers", body: "Let somebody you trust run your pages." },
  { href: "/safety", title: "Safety", body: "Blocks, reports, and controls for parents." },
];
const FAMILY = {
  young: { href: MY_PARENT_PATH, title: "Your parent or guardian", body: "Who can see your messages and activity." },
  grown: { href: PARENT_PATH, title: "My kids", body: "Your teens, and child riders you added." },
};

/** The other places settings live, at the top of Settings. */
export async function SettingsLinks() {
  const links = [...LINKS, (await amIUnder18()) ? FAMILY.young : FAMILY.grown];
  return (
    <nav aria-label="More settings" className="grid gap-2 sm:grid-cols-2">
      {links.map((l) => (
        <Link key={l.href} href={l.href} className="grid min-h-[72px] content-center rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-soft">
          <span className="font-semibold">{l.title}</span><span className="text-[14.5px] text-muted">{l.body}</span>
        </Link>
      ))}
    </nav>
  );
}
