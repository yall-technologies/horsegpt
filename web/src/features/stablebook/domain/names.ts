/** Registered name and barn name stay separate. A barn-name edit never overwrites the registered name. */
export type HorseNames = { registered: string; barn: string | null };

export function keepRegisteredName(current: HorseNames, nextBarn: string | null): HorseNames {
  return { registered: current.registered, barn: nextBarn && nextBarn.trim() ? nextBarn.trim() : current.barn };
}

export function displayName(names: HorseNames): string {
  return names.barn && names.barn !== names.registered ? `${names.barn} (${names.registered})` : names.registered;
}

export function lockRegistryRef(current: string | null, verified: boolean, incoming: string | null): string | null {
  if (verified && current) return current;
  return incoming ?? current;
}
