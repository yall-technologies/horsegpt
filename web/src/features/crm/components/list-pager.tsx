import { ButtonLink } from "@core/ui/button";
import { listHref, type Filters } from "../domain/filters";

export function ListPager({ page, f, shown, total }: { page: string; f: Filters; shown: number; total: number }) {
  const last = f.n * shown;
  if (total <= shown) return null;
  return (
    <nav aria-label="More people" className="flex flex-wrap items-center gap-3">
      {f.n > 1 && <ButtonLink href={listHref(page, f, { n: f.n - 1 })} size="sm">Previous</ButtonLink>}
      <p className="text-muted">{(last - shown + 1).toLocaleString("en-US")} to {Math.min(last, total).toLocaleString("en-US")} of {total.toLocaleString("en-US")}</p>
      {last < total && <ButtonLink href={listHref(page, f, { n: f.n + 1 })} size="sm">Next</ButtonLink>}
    </nav>
  );
}
