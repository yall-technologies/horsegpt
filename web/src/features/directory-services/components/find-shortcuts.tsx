import Link from "next/link";
import { Icon, type IconName } from "@core/ui/icons";
import { myBusinesses } from "../data/pages";
import { bizSwitches } from "../data/switches";

/** The other things people come to Find a pro for. */
export async function FindShortcuts() {
  const [on, mine] = await Promise.all([bizSwitches(), myBusinesses()]);
  const all: [boolean, string, string, IconName][] = [
    [on.quotes, "/directory/ask", "Ask for quotes", "doc"], [on.quotes, "/directory/asks", "My requests and jobs", "envelope"], [true, "/directory/saved", "My pros", "bookmark"], [true, "/book", "Book a time", "calendar"],
    [on.wants, "/directory/ask-around", "Who do you recommend?", "help"], [on.faves, "/directory/faves", "Barn Faves", "trophy"], [mine.rows.length > 0, "/directory/pro", "Run my business", "gauge"],
  ];
  return (
    <nav aria-label="More from Find a pro">
      <ul className="flex gap-2 overflow-x-auto pb-1">
        {all.filter(([show]) => show).map(([, href, label, icon]) => <li key={href}><Link href={href} className="inline-flex min-h-12 items-center gap-2 whitespace-nowrap rounded-[14px] border border-line bg-card px-4 font-semibold text-ink no-underline hover:bg-side hover:text-ink"><Icon name={icon} size={18} className="text-teal" />{label}</Link></li>)}
      </ul>
    </nav>
  );
}
