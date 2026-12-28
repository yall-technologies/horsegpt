import { z } from "zod";

const LABEL = 80, URL_MAX = 400, WORDS = 200, MARKS = 200, PEOPLE = 10, PHOTOS = 100, TOPIC = 40, FILE_NAME = 120, DAY = 86_400, LAT = 90, LNG = 180, SLOW = 0.25, FAST = 4;
const seconds = z.number().min(0).max(DAY);
const flag = z.literal(true).optional();
const id = z.uuid().optional();
const path = z.string().min(1).max(URL_MAX);
const web = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(URL_MAX)]);

/** What the server accepts beside a post. The database checks every piece again. */
export const ExtrasShape = z.object({
  members_only: flag, anonymous: flag, made_with_ai: flag, no_remix: flag, recommends: flag, topic: z.string().max(TOPIC).optional(), tone: z.enum(["sand", "teal", "gold", "ink"]).optional(), listing: id,
  paid_with: z.string().max(LABEL).optional(), paid_with_page: id, lat: z.number().min(-LAT).max(LAT).optional(), lng: z.number().min(-LNG).max(LNG).optional(),
  sticker: z.object({ kind: z.enum(["countdown", "link", "question"]), label: z.string().min(1).max(LABEL), at: z.iso.datetime().optional(), url: web.optional() }).optional(),
  clip: z.object({
    start: seconds.optional(), end: seconds.optional(), speed: z.number().min(SLOW).max(FAST).optional(), muted: z.boolean().optional(),
    chapters: z.array(z.object({ at: seconds, label: z.string().min(1).max(LABEL) })).max(MARKS).optional(), words: z.array(z.object({ from: seconds, to: seconds, text: z.string().min(1).max(WORDS) })).max(MARKS).optional(),
  }).optional(),
  sound_path: path.optional(), sound_of: id, beside: id, beside_how: z.enum(["side", "after"]).optional(), with: z.array(z.uuid()).max(PEOPLE).optional(), captions: z.array(z.string().max(WORDS)).max(PHOTOS).optional(),
  live: z.object({ kind: z.enum(["video", "sound", "together"]), link: web, questions: z.boolean(), starts_at: z.iso.datetime() }).optional(),
  file: z.object({ path, kind: z.enum(["sound", "video", "document"]), name: z.string().max(FILE_NAME), seconds: z.number().int().min(0).max(DAY).nullable() }).optional(),
}).strict();
