import "server-only";
import { ask } from "./call";

/** Everything the directory holds about me, for "Download my data". */
export const directoryData = async (): Promise<Record<string, unknown>> => (await ask<Record<string, unknown>>("my_directory_data")).rows[0] ?? {};
