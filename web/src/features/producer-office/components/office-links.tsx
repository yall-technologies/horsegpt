import Link from "next/link";
import { linkClass } from "./section";

const link = `${linkClass} inline-flex min-h-11 items-center`;
const OFFICE = [["/producer/series", "Points series"], ["/producer/sheets", "Results sheets"], ["/producer/taxes", "Tax paperwork list"]] as const;

/** The parts of the office that cover more than one event. */
export function OfficeLinks() {
  return <nav aria-label="Across your events" className="flex flex-wrap gap-x-5">{OFFICE.map(([href, label]) => <Link key={href} href={href} className={link}>{label}</Link>)}</nav>;
}

/** The two screens other people look at while a class runs. */
export function ClassScreens({ eventId, classId, name }: { eventId: string; classId: string; name: string }) {
  return (
    <p className="flex flex-wrap gap-x-5">
      <Link href={`/producer/events/${eventId}/announcer/${classId}`} className={link}>Announcer screen<span className="sr-only">: {name}</span></Link>
      <Link href={`/board/${classId}`} className={link}>Big-screen board<span className="sr-only">: {name}</span></Link>
    </p>
  );
}
