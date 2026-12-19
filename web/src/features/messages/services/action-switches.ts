import "server-only";
import { switchOn } from "./switch-on";

export type ActionSwitches = { edit: boolean; reactions: boolean; pins: boolean; saved: boolean; threads: boolean; mentionAll: boolean; reminders: boolean; scheduled: boolean;
  translate: boolean; autoTranslate: boolean; richText: boolean; polls: boolean; checklists: boolean; eventsInChat: boolean;
  location: boolean; checkin: boolean };

// Which message actions (and side threads, @all) Admin Studio has on (each off hides the action; existing items stay readable).
export async function actionSwitches(): Promise<ActionSwitches> {
  const [edit, reactions, pins, saved, threads, mentionAll, reminders, scheduled, translate, autoTranslate, richText,
    polls, checklists, eventsInChat, location, checkin] = await Promise.all([
    switchOn("messages_edit_on"), switchOn("messages_reactions_on"), switchOn("messages_pins_on"), switchOn("messages_saved_on"),
    switchOn("messages_threads_on"), switchOn("messages_mentions_all_on"), switchOn("messages_reminders_on"), switchOn("messages_scheduled_on"),
    switchOn("messages_translate_on"), switchOn("messages_auto_translate_on"), switchOn("messages_rich_text_on"),
    switchOn("messages_polls_on"), switchOn("messages_checklists_on"), switchOn("messages_events_in_chat_on"),
    switchOn("messages_location_on"), switchOn("messages_checkin_on"),
  ]);
  return { edit, reactions, pins, saved, threads, mentionAll, reminders, scheduled, translate, autoTranslate, richText, polls, checklists, eventsInChat,
    location, checkin };
}
