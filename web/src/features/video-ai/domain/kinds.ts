// Video and photo AI: the kinds of look, what each needs, and the limits. Safe to import on the phone and
// the server (no secrets, no model calls).
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "./units.ts";

const TWO_DIGITS = 10;

/** Cost cap: every review is ONE model call with at most this many pictures (video frames or photos). */
export const VISION_MAX_IMAGES = 12;
/** Frames taken evenly from a video when the member doesn't pick moments themselves. */
export const VIDEO_AUTO_FRAMES = 10;
/** Longest side of a video frame sent to the model, in pixels. */
export const FRAME_MAX_PX = 768;
/** Longest side of a photo sent to the model (hooves and saddles need a little more detail). */
export const PHOTO_MAX_PX = 1024;
/** One picture after it is made smaller on the phone (a JPEG), in bytes. */
export const IMAGE_MAX_BYTES = 900_000;

/** Where every "add a run" button goes. */
export const ADD_RUN = { label: "Film or add a run", href: "/video/record" };

export type ReviewKind = "ride" | "gait" | "hoof" | "saddle" | "conformation" | "body_condition" | "breed" | "markings";
export const REVIEW_KINDS: ReviewKind[] = ["ride", "gait", "hoof", "saddle", "conformation", "body_condition", "breed", "markings"];
export const isReviewKind = (s: string): s is ReviewKind => (REVIEW_KINDS as string[]).includes(s);

export type PhotoSlot = { key: string; label: string; tip: string; required?: boolean };

export type KindInfo = {
  title: string;        // button and page title
  short: string;        // badge on the list
  blurb: string;        // one line on the hub
  media: "video" | "photos";
  icon: "video" | "camera" | "photo" | "image" | "eye" | "horse" | "search";
  slots?: PhotoSlot[];  // photo kinds: the guided pictures
  guide: string[];      // how to film or photograph it
  careKind?: { kind: string; area: "farrier" | "health"; label: string }; // offer to save on the horse's care records
};

export const KINDS: Record<ReviewKind, KindInfo> = {
  ride: {
    title: "Ride or run feedback", short: "Ride", media: "video", icon: "video",
    blurb: "Upload a ride or run video. Get what went well, 3 things to work on, and notes tied to the moment they happen.",
    guide: [
      "Film from the side or from where a judge would sit, with the whole horse in the picture.",
      "Hold the phone sideways and keep it still. Good light helps.",
      "A short clip (under 2 minutes) gives the clearest feedback.",
    ],
  },
  gait: {
    title: "Gait and lameness check", short: "Gait check", media: "video", icon: "eye",
    blurb: "Film a straight-line trot away and back, then a circle. Get observations and what to tell your vet.",
    guide: [
      "Hard, level ground. Lead the horse on a loose rope so the head can move freely.",
      "Trot in a straight line away from the camera for about 15 steps, turn, and trot straight back.",
      "Then lunge or lead on a circle both ways at a trot, filmed from the side.",
      "Keep the camera at the height of the horse's knees and hold it still.",
    ],
    careKind: { kind: "lameness_check", area: "health", label: "Lameness check" },
  },
  hoof: {
    title: "Hoof scan", short: "Hoof", media: "photos", icon: "camera",
    blurb: "Three hoof photos. See balance, angles, flares and cracks the camera can spot, with notes for your farrier.",
    slots: [
      { key: "solar", label: "Bottom of the hoof (solar view)", tip: "Pick up the foot, clean it out, and shoot straight at the sole.", required: true },
      { key: "lateral", label: "Side of the hoof (lateral view)", tip: "Horse standing square on flat ground. Phone on the ground, level with the hoof." },
      { key: "front", label: "Front of the hoof", tip: "Phone on the ground, straight in front of the hoof." },
    ],
    guide: ["Clean hooves, flat hard ground, daylight. One hoof per scan."],
    careKind: { kind: "hoof_photo", area: "farrier", label: "Hoof photo" },
  },
  saddle: {
    title: "Saddle-fit scan", short: "Saddle fit", media: "photos", icon: "camera",
    blurb: "Photos of the saddle on the horse. Check bridging, wither clearance and a level seat, with notes for your fitter.",
    slots: [
      { key: "side", label: "Side view, saddle on the horse without a pad", tip: "Stand back so the whole saddle and the horse's back are in the picture.", required: true },
      { key: "withers", label: "Wither clearance", tip: "From the front, show the gap between the withers and the pommel or gullet." },
      { key: "gullet", label: "Gullet from behind", tip: "From behind the saddle, look down the channel along the spine." },
    ],
    guide: ["Horse standing square on level ground. No pad, girth done up as you'd ride."],
    careKind: { kind: "saddle_fit", area: "farrier", label: "Saddle-fit photo" },
  },
  conformation: {
    title: "Conformation notes", short: "Conformation", media: "photos", icon: "horse",
    blurb: "A side-on photo. Get plain notes on build, strengths and things to keep an eye on.",
    slots: [
      { key: "side", label: "Side-on photo", tip: "Horse standing square on level ground, whole horse in the picture, phone at shoulder height.", required: true },
      { key: "front", label: "From the front (optional)", tip: "Straight in front, phone at chest height." },
      { key: "rear", label: "From behind (optional)", tip: "Straight behind, a safe distance back." },
    ],
    guide: ["Level ground, horse standing square, nothing blocking the legs."],
  },
  body_condition: {
    title: "Body condition score", short: "Body condition", media: "photos", icon: "photo",
    blurb: "A side-on photo. Get a Henneke body condition estimate from 1 to 9 with the reasons.",
    slots: [
      { key: "side", label: "Side-on photo", tip: "Whole horse, standing square, no blanket. Daylight, no harsh shadows.", required: true },
      { key: "rear", label: "From behind (optional)", tip: "Shows the tailhead and hips." },
    ],
    guide: ["Photos can't feel fat cover. Run your hand along the ribs too."],
    careKind: { kind: "body_condition", area: "health", label: "Body condition score" },
  },
  breed: {
    title: "Breed and color", short: "Breed and color", media: "photos", icon: "image",
    blurb: "A side-on photo. Get the likely breed or type and coat color, with how sure it is.",
    slots: [
      { key: "side", label: "Side-on photo", tip: "Whole horse in daylight.", required: true },
      { key: "face", label: "Face (optional)", tip: "Straight on, shows the face markings." },
    ],
    guide: ["Only papers or a DNA test can prove breed. This is a best guess from the picture."],
  },
  markings: {
    title: "Markings match", short: "Markings", media: "photos", icon: "search",
    blurb: "A photo of a horse. Get its color and markings, and which of your horses it most looks like.",
    slots: [
      { key: "side", label: "Side-on photo", tip: "Whole horse, legs showing.", required: true },
      { key: "face", label: "Face (optional)", tip: "Straight on, shows the star, blaze or snip." },
    ],
    guide: [],
  },
};

export const DISCIPLINES = [
  "Barrel racing", "Pole bending", "Breakaway roping", "Team roping", "Tie-down roping", "Reining", "Cutting",
  "Ranch riding", "Western pleasure", "Trail class", "Dressage", "Show jumping", "Eventing", "Hunter",
  "Trail or pleasure riding", "Other",
] as const;

export const RIDE_FOCUS = [
  "Rider position", "Horse's balance and frame", "Turns and the pattern", "Speed and rate", "Transitions", "Anything you see",
] as const;

/** "0:04.2" from milliseconds. */
export function clock(ms: number) {
  const s = Math.max(0, ms) / MS_PER_SECOND;
  const m = Math.floor(s / SECONDS_PER_MINUTE);
  const rest = s - m * SECONDS_PER_MINUTE;
  return `${m}:${rest < TWO_DIGITS ? "0" : ""}${rest.toFixed(1)}`;
}
