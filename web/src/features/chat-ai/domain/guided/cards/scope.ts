// Which horses a card is about, shared by every subject.
import { nameOf, type Horse, type MyRecords } from "../records.ts";
import { joined } from "./format.ts";
import type { Asked } from "./ask.ts";

export type Ctx = {
  records: MyRecords; asked: Asked; today: string; tz: string; message: string;
  /** The horses named, or all of them when none is. */
  horses: Horse[];
  /** True when the message (or the one before) names them. */
  named: boolean;
};

/** A horse's name, with the registered name when another horse shares it. */
export function label(ctx: Ctx, horse: Horse): string {
  const name = nameOf(horse);
  const twin = ctx.records.horses.rows.some((h) => h.id !== horse.id && nameOf(h).toLowerCase() === name.toLowerCase());
  if (!twin) return name;
  return horse.name !== name ? `${name} (${horse.name})` : `${name} (${[horse.color, horse.sex, horse.foalYear].filter(Boolean).join(", ") || "no details on file"})`;
}

export const who = (ctx: Ctx) => (ctx.named || ctx.horses.length === 1 ? joined(ctx.horses.map((h) => label(ctx, h))) : "each of my horses");
export const about = (ctx: Ctx) => (ctx.named ? joined(ctx.horses.map((h) => label(ctx, h))) : "all horses");
export const horseHref = (ctx: Ctx, fallback: string) => (ctx.horses.length === 1 ? `/horses/a-${ctx.horses[0]!.id}` : fallback);
