import { buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { googleLink, outlookLink, type CalendarEvent } from "../domain/calendar-links";

export function CalendarButtons({ e, slug }: { e: CalendarEvent; slug: string }) {
  return (
    <details className="relative">
      <summary className={buttonClass("secondary", "md", "cursor-pointer list-none")}><Icon name="calendar" />Add to calendar</summary>
      <ul className="absolute z-20 mt-1 grid min-w-60 gap-1 rounded-[14px] border border-line bg-card p-2">
        <li><a href={`/events/${slug}/ics`} download className="flex min-h-12 items-center rounded-[10px] px-3 font-semibold no-underline hover:bg-soft">Phone or computer</a></li>
        <li><a href={googleLink(e)} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center rounded-[10px] px-3 font-semibold no-underline hover:bg-soft">Google Calendar</a></li>
        <li><a href={outlookLink(e)} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center rounded-[10px] px-3 font-semibold no-underline hover:bg-soft">Outlook</a></li>
      </ul>
    </details>
  );
}
