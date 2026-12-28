"use server";
import { getTz } from "@core/config/tz";
import { send, told } from "@core/desk/call";
import { id, maybe, text, ticked } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { safeTz, zonedToUtc } from "@/lib/care-dates";
import { CLUB_WORDS } from "../domain/words";

export async function saveMeeting(_: DeskResult, f: FormData): Promise<DeskResult> {
  const group = id(f, "group"), day = maybe(f, "day"), start = maybe(f, "start"), end = maybe(f, "end"), meeting = id(f, "meeting");
  if (!group) return STALE;
  if (!day || !start) return wrong("Pick the day and the start time.");
  if (end && end < start) return wrong("The end time is before the start time.");
  const zone = maybe(f, "tz"), tz = zone ? safeTz(zone) : await getTz();
  const p = { title: text(f, "title"), starts_at: zonedToUtc(day, start, tz), ends_at: end ? zonedToUtc(day, end, tz) : null, place: maybe(f, "place"), agenda: maybe(f, "agenda"), called_off: ticked(f, "called_off") };
  const sent = await send<string>("club_meeting_save", { p_group: group, p_meeting: meeting, p }, CLUB_WORDS);
  return told(sent, "Saved.", "/clubs", sent.ok && !meeting ? `/clubs/${group}/meetings/${sent.data}` : undefined);
}
