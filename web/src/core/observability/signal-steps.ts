// Speed steps in thousandths of a second. The database takes only these (change file 20261224183000), so keep the two in step.
const INSTANT = 100;
const QUICK = 200;
const SMOOTH = 300;
const GOOD = 500; // the launch target: 95 of 100 answers within half a second
const NOTICEABLE = 800;
const SLOW = 1200;
const WAITING = 2000;
const TOO_SLOW = 4000;
const PEOPLE_LEAVE = 8000;
/** Slower than all the others. */
export const SLOWEST_STEP = 1_000_000;

const SPEED_STEPS = [INSTANT, QUICK, SMOOTH, GOOD, NOTICEABLE, SLOW, WAITING, TOO_SLOW, PEOPLE_LEAVE, SLOWEST_STEP];

export const speedStep = (ms: number): number => SPEED_STEPS.find((s) => ms <= s) ?? SLOWEST_STEP;
