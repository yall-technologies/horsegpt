"use client";
import { Button } from "@core/ui";
import { icsText, type CalendarEvent } from "../domain/together";

/** Makes a calendar file right here in the browser and saves it. */
export function LiveCalendar({ event }: { event: CalendarEvent }) {
  const save = () => {
    const url = event.url || window.location.href;
    const about = [event.about, url].filter(Boolean).join("\n\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([icsText({ ...event, about, url })], { type: "text/calendar;charset=utf-8" }));
    link.download = "live-lesson.ics";
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return <Button icon="calendar" onClick={save} className="w-full sm:w-auto sm:justify-self-start">Add to my calendar</Button>;
}
