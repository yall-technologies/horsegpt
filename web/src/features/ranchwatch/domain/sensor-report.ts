import { z } from "zod";
import { SENSOR } from "../config/limits";

// What a sensor or its hub sends: its battery, and every alert it kept while it had no signal. No alerts means "I'm here".
export const SensorReport = z.object({
  battery: z.number().int().min(0).max(SENSOR.fullPct).nullable().default(null),
  alerts: z.array(z.object({
    seq: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    at: z.string().datetime({ offset: true }),
    title: z.string().trim().min(1).max(SENSOR.title),
  })).max(SENSOR.batch).default([]),
});
export type SensorReport = z.infer<typeof SensorReport>;
