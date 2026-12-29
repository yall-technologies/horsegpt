// The ways members really talk, one list per subject and per kind of care. Also every word a card can answer for.
export type Topic =
  | "worm" | "fecal" | "vaccine" | "coggins" | "certificate" | "farrier" | "shoes" | "trim"
  | "float" | "dental" | "vet" | "medication" | "therapy" | "feed";
export type Subject = "details" | "care" | "calendar" | "money" | "vitals" | "rides" | "goals" | "stock" | "horses";

const list = (text: string) => text.split(",").map((w) => w.trim()).filter(Boolean);

export const TOPIC_WORDS: Record<Topic, string[]> = {
  worm: list("worm, wormed, worming, wormer, dewormed, deworm, deworming, dewormer, de wormed, de worming"),
  fecal: list("fecal, fecals, fecal count, egg count, fecal egg count"),
  vaccine: list("shot, shots, vaccine, vaccines, vaccinated, vaccination, vaccinations, vaccinate, booster, boosters, rabies, tetanus, west nile, flu, rhino, strangles, ewt, sleeping sickness, 5 way, 4 way"),
  coggins: list("coggins, coggin"),
  certificate: list("health certificate, health cert, cvi, health papers"),
  farrier: list("farrier, hoof, hooves, feet done, feet, horseshoer"),
  shoes: list("shod, shoe, shoes, shoed, shoeing, reset, new shoes"),
  trim: list("trim, trims, trimmed, trimming"),
  float: list("float, floated, floating, floats, teeth floated"),
  dental: list("teeth, tooth, dental, dentist"),
  vet: list("vet, vet out, vet visit, vet visits, veterinarian, doctor, checkup, check up"),
  medication: list("medication, medications, meds, medicine"),
  therapy: list("chiro, chiropractor, chiropractic, massage, massaged, laser, therapy, adjusted, adjustment"),
  feed: list("feed, fed, feeding, eat, eats, eating, supplement, supplements, ration"),
};

export const SUBJECT_WORDS: Record<Exclude<Subject, "care">, string[]> = {
  details: list("how old, age, born, foal year, foaled, breed, sex, color, colour, sire, dam, mother, father, mom, dad, out of, by what stud, mare or gelding, registered, registered name, breeding, details, tell me about, info on, information on"),
  calendar: list("next, due, coming up, upcoming, schedule, scheduled, calendar, appointment, appointments, appt, appts, overdue, past due, behind, booked, reminder, reminders, planned, coming, today, tomorrow, missed, going on, to do, need to do, on the books"),
  money: list("spend, spent, handed over, forked over, spending, cost, costs, costing, paid, pay, expense, expenses, bill, bills, money, charge, charged, dollars, how much did, how much have"),
  vitals: list("temp, temperature, pulse, heart rate, respiration, breathing, weight, weigh, weighs, weighed, weighing, body score, body condition, vitals, pounds, lbs, gained, gaining, losing, lost weight, put on, drop, dropped, gain"),
  rides: list("ride, rides, rode, ridden, riding, lesson, lessons, workout, workouts, practice, practiced, trail ride, trail rides, run, runs, worked, work, saddle time, minutes, session, sessions, ran"),
  goals: list("goal, goals"),
  stock: list("run at all, never run, never used, cattle, cow, cows, steer, steers, heifer, heifers, calf, calves, bull, bulls, goat, goats, sheep, stock, head, herd, tag, tags, number"),
  horses: list("how many horses, my horses, list horses, list my horses, list the horses, list our horses, which horses, what horses, horses do, mares, geldings, stallions, fillies, colts, how many mares, how many geldings, names of my horses"),
};

/** Small words that change nothing about which card answers. */
const FILLER = `a, about, again, all, already, am, an, and, any, anything, are, around, as, ask, at, back, barn, be, been, being, but, by, can, check, could, come, came, comes, happen, happened,
count, current, date, dates, day, days, did, do, does, doing, done, down, each, ever, every, for, from, get, gets, getting, give, given, go, going, good, got, had,
has, have, having, he, her, hers, hey, hi, him, his, horse, horses, how, i, if, in, info, is, it, its, just, know, last, latest, let, lately, like, list, log, long,
many, me, mine, month, months, most recent, much, my, need, needed, needs, new, now, of, ok, okay, on, or, our, out, over, please, pony, put, recent, recently, record,
records, remind, right, said, say, see, she, show, since, so, some, still, tell, that, the, their, them, then, there, these, they, thing, things, this, those, time,
times, to, up, us, visit, visits, was, we, week, weeks, were, what, when, which, who, will, with, work, would, year, years, yet, you, your, open, met, total,
altogether, far, history, information, one, ones, everything, everyone, everybody, look, looks, find, found, give me, pull, read, file, thanks, thank, also, same, too, here, last one, next one,
farm, ranch, ship, reading, readings, change, changed, expire, expires, expired, still good, up to date, used, use, uses, logged, have been, i've, what's, when's,
how's, who's, where's, that's, it's, i'm, we've, gelding, mare, stallion, filly, colt, sold, names, name, number, kind, type, expiration, valid, test, tested, tests, result, results, lol, lmao, please, pls, anyway, whats, yall, tryna, hey, so, um, actually, sorry,
yes, yeah, exactly, roughly, quick, question, currently, right now, though, blow, blew, running, looked, looking, seen, saw, another, everybody, anybody, missed, past, away,
left, write, wrote, written, note, notes, about, registered, breeding, mom, dad, drop, dropped, behind, gone, whole, bunch, stand, standing, lookup, remember, forgot, wondering, wanna, need to, want, check on, supposed, took, taken, take, havent, hasnt, didnt, got, havin, makin, kindly, ma'am, sir, please, real, really, even, ago, handed, anyone, someone, somebody, nobody, taking,
supposed, kindly, confirm, advise, grateful, furnish, provide, state, exactly, precisely, specifically, overall, altogether, honestly, literally, basically, kinda, sorta, dang, darn, heck, haha, omg, dude, wait, oh, well, alright, anyhow, anyways,
hmm, ya, gonna, today's, recorded, correct, fella, old, whichever, morning, afternoon, evening, hello, dear, sincerely, regards, amount, slacking, pulled, drawn, pull, exact, further, everybody's, anybody's, anyone's,
together, combined, added, altogether, them, em, spent on, far`;

/** Words only some subjects can answer for. */
export const SUBJECT_EXTRA: Partial<Record<Subject, string[]>> = {
  vitals: list("than, before, since the, gain, gained, loss, lose, lost, put on, drop, dropped"),
  money: list("vet, farrier, dental, feed, hay, grain, pellets, supplement, supplements, bedding, shavings, straw, board, boarding, training, trainer, lesson, lessons, entry, entries, entry fees, fees, fee, fuel, diesel, gas, hauling, haul, trailer, tack, equipment, saddle, blanket, insurance, breeding, stud, staff, payroll, wages, other, category, categories, on what, where did it go, come to, comes to, horse insurance, entry fees"),
  rides: list("make, made, fast, clock, clocked, race, show, jackpot, rodeo, class, minutes, minute, hours, hour, timed, trail, pattern, fitness, rest"),
  goals: list("remaining, earliest, date, knock, knocked, knocked out, at, met, close,  finish, finished, working on, hit"),
  calendar: list("event, events, plan, plans, something, anything due"),
  stock: list("make, made, head, ran, rest, rested, run, runs, never, not, aint, ain't, hasn't, haven't, been, at all, unused, worked"),
};

export const VOCABULARY: readonly string[] = [
  ...list(FILLER), ...Object.values(TOPIC_WORDS).flat(), ...Object.values(SUBJECT_WORDS).flat(),
];
