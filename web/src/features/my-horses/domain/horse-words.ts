// The words shown for each stored value. The values are the ones the database accepts on horsegpt.animals.
export const SEXES = [["", "Not set"], ["mare", "Mare"], ["gelding", "Gelding"], ["stallion", "Stallion"], ["filly", "Filly"], ["colt", "Colt"], ["unknown", "Don't know"]] as const;
export const SPECIES = [["horse", "Horse or pony"], ["donkey", "Donkey"], ["mule", "Mule"], ["other", "Other"]] as const;
export const STATUSES = [["not_for_sale", "Mine, not for sale"], ["for_sale", "For sale"], ["for_lease", "For lease"], ["sold", "Sold (past horse)"], ["leased", "Leased out"]] as const;
export const JOBS = [["competing", "Competing"], ["in_training", "In training"], ["broodmare", "Broodmare"], ["stallion", "Breeding stallion"], ["young", "Young horse"], ["ranch", "Ranch work"],
  ["pleasure", "Pleasure"], ["lesson", "Lessons"], ["retired", "Retired"], ["other", "Other"]] as const;
export const NUMBER_KINDS = [["registration", "Registration"], ["microchip", "Microchip"], ["tattoo", "Lip tattoo"], ["brand", "Brand"], ["passport", "Passport"], ["ueln", "UELN (life number)"], ["other", "Other"]] as const;

type Pairs = readonly (readonly [string, string])[];
export const wordFor = (pairs: Pairs, value: string | null | undefined) => pairs.find(([k]) => k === value)?.[1] ?? value ?? "";
export const isOneOf = (pairs: Pairs, value: string) => pairs.some(([k]) => k !== "" && k === value);
