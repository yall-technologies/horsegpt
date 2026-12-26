// Exercise library for training plans, and rider fitness programs.
// These are standard, widely taught exercises (the kind found in Pony Club, AQHA, USDF and NBHA
// teaching material). Minutes are typical session lengths, not rules: shorten for young, unfit or
// older horses, and ask your trainer or vet before starting a horse back after time off.

export type ExerciseGroup = "groundwork" | "flatwork" | "speed" | "reining" | "jumping" | "conditioning";
export type Exercise = { key: string; group: ExerciseGroup; title: string; minutes: number; how: string };

export const GROUP_LABEL: Record<ExerciseGroup, string> = {
  groundwork: "Groundwork",
  flatwork: "Flatwork",
  speed: "Barrels and speed",
  reining: "Reining and ranch",
  jumping: "Jumping",
  conditioning: "Conditioning",
};

export const EXERCISES: Exercise[] = [
  // Groundwork
  { key: "lunge-walk-trot", group: "groundwork", title: "Lunging at walk and trot", minutes: 15, how: "Big circle (about 20 m) both ways. Ask for steady rhythm and clean changes between walk and trot. Keep it short and even on each side." },
  { key: "yield-hind", group: "groundwork", title: "Yield the hindquarters", minutes: 10, how: "From the ground, ask the horse to step its hind legs across and around while the front stays quiet. A few good steps each way, then rest." },
  { key: "yield-fore", group: "groundwork", title: "Yield the forehand", minutes: 10, how: "Ask the front end to step across and around while the hind end stays in place. Reward the first try." },
  { key: "back-up-ground", group: "groundwork", title: "Back up from the ground", minutes: 5, how: "Light pressure on the lead or chest until the horse steps back. Ask for straight steps, then release." },
  { key: "desensitize", group: "groundwork", title: "Sacking out and new objects", minutes: 10, how: "Introduce a flag, tarp or rope calmly. Approach and retreat. Stop while the horse is relaxed." },
  // Flatwork
  { key: "walk-warmup", group: "flatwork", title: "Long-and-low walk warm-up", minutes: 10, how: "Loose rein walk on straight lines and big turns to loosen the back before asking for more." },
  { key: "transitions", group: "flatwork", title: "Transitions", minutes: 15, how: "Walk-trot-walk and trot-canter-trot at markers. Aim for smooth, prompt changes with light aids." },
  { key: "circles-serpentines", group: "flatwork", title: "Circles and serpentines", minutes: 15, how: "20 m and 15 m circles, then 3- or 4-loop serpentines. Keep the bend and the rhythm the same." },
  { key: "leg-yield", group: "flatwork", title: "Leg yield", minutes: 10, how: "From the quarter line back to the rail, moving forward and sideways. A few steps, then straight." },
  { key: "trot-poles", group: "flatwork", title: "Trot poles", minutes: 10, how: "3 to 5 poles on the ground about 1.3 m (4 to 4.5 ft) apart. Trot through the middle, keep the rhythm." },
  { key: "two-point", group: "flatwork", title: "Two-point position", minutes: 10, how: "Rider stands slightly out of the saddle at the trot to build leg strength and balance." },
  { key: "cool-down", group: "flatwork", title: "Cool-down walk", minutes: 10, how: "Walk on a loose rein until breathing is back to normal and the chest is cool." },
  // Barrels and speed
  { key: "barrel-walk", group: "speed", title: "Pattern at the walk", minutes: 15, how: "Walk the barrel pattern with correct pockets and a rate before each barrel. Build the habit slow." },
  { key: "barrel-trot", group: "speed", title: "Pattern at the trot", minutes: 15, how: "Trot the pattern, staying in your pocket and keeping the shoulder up around each barrel." },
  { key: "barrel-circles", group: "speed", title: "Circles around one barrel", minutes: 10, how: "Even-sized circles around a single barrel to work on bend and staying off the barrel." },
  { key: "rate-stop", group: "speed", title: "Rate and stop on a line", minutes: 10, how: "Lope a straight line and ask the horse to rate (shorten) at a marker, then go again." },
  { key: "pole-bending-walk", group: "speed", title: "Pole bending pattern, slow", minutes: 10, how: "Weave the poles at the walk or trot to teach clean lead changes and staying soft." },
  // Reining and ranch
  { key: "stops", group: "reining", title: "Stops", minutes: 10, how: "From a lope, sit, say whoa and wait. Only a few good stops per day, to protect the hocks." },
  { key: "rollbacks", group: "reining", title: "Rollbacks", minutes: 10, how: "Stop, then turn 180° over the hocks and lope off the other way. Keep it slow at first." },
  { key: "spins", group: "reining", title: "Turnarounds (spins)", minutes: 10, how: "Ask for a few correct steps with the inside hind as the pivot. Quality before speed." },
  { key: "lead-changes", group: "reining", title: "Lead changes", minutes: 10, how: "Change leads through the middle of a figure eight. Ask only when the horse is straight and ready." },
  { key: "sidepass", group: "reining", title: "Sidepass over a pole", minutes: 10, how: "Move straight sideways with the pole between front and hind feet. Both directions." },
  { key: "gate", group: "reining", title: "Opening a gate", minutes: 10, how: "Work through a rope or real gate: approach, sidepass, open, walk through and close." },
  // Jumping
  { key: "crossrails", group: "jumping", title: "Cross-rails", minutes: 15, how: "Low cross-rails at trot, then canter. Keep a steady rhythm to the jump and away from it." },
  { key: "gymnastic", group: "jumping", title: "Gymnastic line", minutes: 15, how: "A trot pole, then a small fence with a set stride after it. Teaches the horse to rock back and use itself." },
  { key: "courses", group: "jumping", title: "Short course", minutes: 20, how: "Link 4 to 6 small fences with good turns and the right lead. Walk the horse between tries." },
  // Conditioning
  { key: "hill-walk", group: "conditioning", title: "Hill walking", minutes: 20, how: "Walk up and down gentle hills to build the hind end and topline with little strain on the legs." },
  { key: "long-trot", group: "conditioning", title: "Long trot sets", minutes: 20, how: "Trot in sets (for example 3 sets of 5 minutes) with walk breaks. Add a minute a week." },
  { key: "lope-sets", group: "conditioning", title: "Lope sets", minutes: 20, how: "Lope in sets with walk breaks to build wind. Check breathing comes back down within 10 minutes." },
  { key: "trail-hack", group: "conditioning", title: "Trail ride or hack out", minutes: 45, how: "A relaxed ride out of the arena on varied ground. Good for the mind and the legs." },
  { key: "rest-turnout", group: "conditioning", title: "Rest day with turnout", minutes: 0, how: "No riding. Turnout or a hand walk so the horse can move freely and recover." },
];

export const EXERCISE_BY_KEY = new Map(EXERCISES.map((e) => [e.key, e]));

// ---- Rider fitness ----------------------------------------------------------
// Three 4-week programs of 3 sessions a week (12 sessions). Common bodyweight exercises; stop if
// anything hurts and check with a doctor if you have an injury or health worry.

export type FitnessSession = { day: number; title: string; minutes: number; moves: string[] };
export type FitnessProgram = { key: string; title: string; why: string; sessions: FitnessSession[] };

function program(key: string, title: string, why: string, weeks: { title: string; minutes: number; moves: string[] }[][]): FitnessProgram {
  const sessions: FitnessSession[] = [];
  for (const w of weeks) for (const s of w) sessions.push({ day: sessions.length + 1, ...s });
  return { key, title, why, sessions };
}

const CORE_A = ["Plank, 3 × 20–30 s", "Dead bug, 3 × 8 each side", "Bird dog, 3 × 8 each side", "Glute bridge, 3 × 12"];
const CORE_B = ["Side plank, 3 × 20 s each side", "Single-leg stand, eyes closed, 3 × 30 s each leg", "Russian twist, 3 × 12", "Superman hold, 3 × 20 s"];
const LEG_A = ["Bodyweight squat, 3 × 12", "Wall sit, 3 × 30 s", "Calf raise, 3 × 15", "Side-lying leg lift, 3 × 12 each side"];
const LEG_B = ["Reverse lunge, 3 × 8 each leg", "Sumo squat hold, 3 × 30 s", "Step-ups on a sturdy step, 3 × 10 each leg", "Clamshell, 3 × 15 each side"];
const CARDIO_A = ["5 min brisk walk warm-up", "Intervals: 1 min jog, 2 min walk × 5", "5 min easy walk", "Stretch hips and calves"];
const CARDIO_B = ["5 min brisk walk warm-up", "Jumping jacks 30 s, march 30 s × 8", "Mountain climbers 20 s, rest 40 s × 5", "Stretch hips and back"];

export const FITNESS_PROGRAMS: FitnessProgram[] = [
  program("core", "Core and balance", "A steady core keeps you quiet in the saddle and helps you stay on when the horse moves suddenly.", [
    [{ title: "Core basics", minutes: 15, moves: CORE_A }, { title: "Balance", minutes: 15, moves: CORE_B }, { title: "Core basics", minutes: 15, moves: CORE_A }],
    [{ title: "Balance", minutes: 18, moves: CORE_B }, { title: "Core basics", minutes: 18, moves: CORE_A }, { title: "Balance", minutes: 18, moves: CORE_B }],
    [{ title: "Core, longer holds", minutes: 20, moves: CORE_A.map((m) => m.replace("20–30 s", "40 s")) }, { title: "Balance", minutes: 20, moves: CORE_B }, { title: "Core, longer holds", minutes: 20, moves: CORE_A.map((m) => m.replace("20–30 s", "40 s")) }],
    [{ title: "Mixed core and balance", minutes: 25, moves: [...CORE_A.slice(0, 2), ...CORE_B.slice(0, 2)] }, { title: "Balance", minutes: 25, moves: CORE_B }, { title: "Mixed core and balance", minutes: 25, moves: [...CORE_A.slice(2), ...CORE_B.slice(2)] }],
  ]),
  program("legs", "Leg strength", "Strong legs and seat help you keep your position in two-point, through stops and over fences.", [
    [{ title: "Legs A", minutes: 15, moves: LEG_A }, { title: "Legs B", minutes: 15, moves: LEG_B }, { title: "Legs A", minutes: 15, moves: LEG_A }],
    [{ title: "Legs B", minutes: 18, moves: LEG_B }, { title: "Legs A", minutes: 18, moves: LEG_A }, { title: "Legs B", minutes: 18, moves: LEG_B }],
    [{ title: "Legs A, longer", minutes: 20, moves: LEG_A.map((m) => m.replace("30 s", "45 s")) }, { title: "Legs B", minutes: 20, moves: LEG_B }, { title: "Legs A, longer", minutes: 20, moves: LEG_A.map((m) => m.replace("30 s", "45 s")) }],
    [{ title: "Legs, full", minutes: 25, moves: [...LEG_A, ...LEG_B.slice(0, 2)] }, { title: "Legs B", minutes: 25, moves: LEG_B }, { title: "Legs, full", minutes: 25, moves: [...LEG_B, ...LEG_A.slice(0, 2)] }],
  ]),
  program("cardio", "Cardio for riders", "Better wind means you ride the whole pattern, course or trail without tiring and losing position.", [
    [{ title: "Walk-jog intervals", minutes: 20, moves: CARDIO_A }, { title: "Home cardio", minutes: 15, moves: CARDIO_B }, { title: "Walk-jog intervals", minutes: 20, moves: CARDIO_A }],
    [{ title: "Home cardio", minutes: 18, moves: CARDIO_B }, { title: "Walk-jog intervals", minutes: 22, moves: CARDIO_A.map((m) => m.replace("× 5", "× 6")) }, { title: "Home cardio", minutes: 18, moves: CARDIO_B }],
    [{ title: "Walk-jog intervals", minutes: 25, moves: CARDIO_A.map((m) => m.replace("1 min jog, 2 min walk × 5", "2 min jog, 1 min walk × 6")) }, { title: "Home cardio", minutes: 20, moves: CARDIO_B }, { title: "Walk-jog intervals", minutes: 25, moves: CARDIO_A.map((m) => m.replace("1 min jog, 2 min walk × 5", "2 min jog, 1 min walk × 6")) }],
    [{ title: "Steady jog", minutes: 25, moves: ["5 min brisk walk warm-up", "15 min easy jog or bike", "5 min walk and stretch"] }, { title: "Home cardio", minutes: 22, moves: CARDIO_B }, { title: "Steady jog", minutes: 30, moves: ["5 min brisk walk warm-up", "20 min easy jog or bike", "5 min walk and stretch"] }],
  ]),
];

export const FITNESS_BY_KEY = new Map(FITNESS_PROGRAMS.map((p) => [p.key, p]));
/** What we save on the log for a fitness session, so we can tell which ones are done. */
export const fitnessWhat = (p: FitnessProgram, s: FitnessSession) => `${p.title}, day ${s.day}: ${s.title}`;

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
