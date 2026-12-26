import "server-only";
import { ask } from "./call";

export type Moment = { kind: "foal" | "horse" | "birthday" | "friends"; name: string; ref: string; years: number };
export const lifeMoments = () => ask<Moment>("life_moments");
export const myTime = () => ask<{ on_day: string; seconds: number; streak: number }>("my_time");
