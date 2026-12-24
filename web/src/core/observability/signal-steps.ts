/** Speed steps in thousandths of a second. The database takes only these; the last one means "slower than all the others". */
export const SPEED_STEPS = [100, 200, 300, 500, 800, 1200, 2000, 4000, 8000, 1_000_000] as const;
export const SLOWEST_STEP = 1_000_000;

export const speedStep = (ms: number): number => SPEED_STEPS.find((s) => ms <= s) ?? SLOWEST_STEP;
