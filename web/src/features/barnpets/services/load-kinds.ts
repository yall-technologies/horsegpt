import "server-only";
import { choices } from "@core/forms/show";
import { liveText } from "@core/policy/live";

/** The kinds of pet an admin lists. */
export const loadKinds = async (): Promise<string[]> => choices(await liveText("barnpets_kinds"));
