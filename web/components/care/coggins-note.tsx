import Link from "next/link";
import { todayIn } from "@/lib/care-dates";
import { latestPapers } from "@/lib/data/travel";
import { gateCoggins } from "@features/uploads-documents";
import { getTz } from "@core/config/tz";
import { Icon } from "@core/ui/icons";

type Horse = { id: string; name: string };

/** Reads the Coggins already on each horse and says which ones need attention. It saves nothing, and shows nothing when all are good. */
export async function CogginsNote({ horses, why }: { horses: Horse[]; why: string }) {
  if (!horses.length) return null;
  const [papers, tz] = await Promise.all([latestPapers(horses.map((h) => h.id)), getTz()]);
  if (papers.failed) return <p role="alert" className="error-box">The Coggins check didn&rsquo;t load. Reload the page to try again.</p>;
  const today = todayIn(tz);
  const open = horses.map((h) => {
    const c = papers.byHorse.get(h.id)?.coggins;
    return { ...h, check: gateCoggins(c ? { testedOn: c.date, expiresOn: c.expiresOn, result: c.result } : null, today) };
  }).filter((h) => h.check.state !== "ok");
  if (!open.length) return null;
  return (
    <section aria-label="Coggins check" className="grid gap-2 rounded-[14px] border border-line bg-side p-4">
      <p className="flex items-start gap-2 font-semibold"><Icon name="alert" className="mt-0.5 shrink-0 text-gold-ink" />{why}</p>
      <ul className="grid gap-1">
        {open.map((h) => (
          <li key={h.id} className="long-text">
            <strong>{h.name}:</strong> {h.check.state === "none" ? "No Coggins on file that you can see" : h.check.words}.{" "}
            <Link href={`/health/coggins?horse=${h.id}`} className="inline-flex min-h-11 items-center font-semibold underline">Add a Coggins</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
