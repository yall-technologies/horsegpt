// The built-in exercises, still read by the chat's lesson tool. The riding app itself reads them from ride_lists ("exercise").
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
