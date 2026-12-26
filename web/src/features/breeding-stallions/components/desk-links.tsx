import { ButtonLink } from "@core/ui/button";

export function DeskLinks({ id, name, year }: { id: string; name: string; year: number }) {
  const page = `/stallions/${encodeURIComponent(name)}?id=${id}`;
  const links = [["See his public page", page], ["Offspring", `/horses/a-${id}/offspring`], ["Bookings", `/breeding/bookings?stallion=${id}`], ["Semen orders", "/breeding/orders"], ["Season report", `/breeding/stallion/${id}/report?year=${year}`]] as const;
  return (
    <nav aria-label="More for this stallion" className="flex flex-wrap gap-2">
      {links.map(([label, href]) => <ButtonLink key={label} href={href} size="sm">{label}</ButtonLink>)}
    </nav>
  );
}
