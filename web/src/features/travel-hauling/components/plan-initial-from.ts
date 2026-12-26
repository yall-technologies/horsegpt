import type { Trip } from "@/lib/data/travel";
import type { TripPlan } from "../data/trip-plan";
import type { PlanInitial } from "./plan-initial";

/** A saved trip as the form's starting values. */
export const planInitialFrom = (t: Trip, p: TripPlan | null): PlanInitial => ({
  title: t.title, leaveOn: t.leaveOn, returnOn: t.returnOn, fromState: t.fromState, toStates: t.toStates, destination: t.destination,
  horseIds: t.animalIds, trailerId: t.trailerId, notes: t.notes, leaveTime: p?.leaveTime, purpose: p?.purpose, transport: p?.transport,
  fromPlace: p?.fromPlace, truckId: p?.truckId, miles: p?.miles, fuelMpg: p?.fuelMpg, fuelPriceCents: p?.fuelPriceCents,
});
