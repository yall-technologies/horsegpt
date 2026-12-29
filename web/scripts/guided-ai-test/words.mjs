// The instructions and word lists as the change files put them in Admin, so a test runs on what the site starts with.
import { readFileSync } from "node:fs";
const file = (name) => readFileSync(new URL(`../../supabase/migrations/${name}.sql`, import.meta.url), "utf8");
const guided = file("20261229040000_horsegpt_guided_flow"), lists = guided, older = file("20261223087000_horsegpt_ai_tools_as_settings");
const setting = (sql, key) => JSON.parse(new RegExp(`\\('${key}', '((?:[^']|'')*)'::jsonb`).exec(sql)[1].replaceAll("''", "'"));
export const words = { pick: setting(guided, "chat_guided_instruction") };
export const limits = { most: setting(guided, "chat_guided_choices"), reply: setting(guided, "chat_guided_reply_tokens") };
export const questionWords = { questionStarts: setting(lists, "chat_question_starts"), orderStarts: setting(lists, "chat_order_starts"), orderWords: setting(lists, "chat_order_words"), hellos: setting(lists, "chat_hello_words") };
export const emergency = /\('ai_emergency_words', to_jsonb\('((?:[^']|'')*)'/.exec(older)[1].replaceAll("''", "'").split(",").map((w) => ` ${w.trim().toLowerCase()} `);
