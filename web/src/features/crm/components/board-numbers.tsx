import { NumberRow } from "@core/desk/bits";
import type { Board } from "../data/list";
import { listHref, readFilters } from "../domain/filters";

export function BoardNumbers({ b, page }: { b: Board; page: string }) {
  const at = (change: Parameters<typeof listHref>[2]) => listHref(page, readFilters({}), change);
  return (
    <NumberRow items={[
      { label: "Kept on your list", value: b.kept }, { label: "Follow up now", value: b.due, href: at({ due: true }) },
      { label: "New", value: b.new, href: at({ stage: "new" }) }, { label: "Talking", value: b.talking, href: at({ stage: "talking" }) },
      { label: "Customers", value: b.customer, href: at({ stage: "customer" }) }, { label: "Past", value: b.past, href: at({ stage: "past" }) },
    ]} />
  );
}
