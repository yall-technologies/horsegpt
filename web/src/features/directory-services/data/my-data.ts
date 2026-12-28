import "server-only";
import { ask } from "./call";

const MISSED = { problem: "This part could not be read just now. Download the file again in a few minutes." };
/** Everything the directory holds about me, for "Download my data". */
export const directoryData = async (): Promise<Record<string, unknown>> => {
  const r = await ask<Record<string, unknown>>("my_directory_data");
  return r.rows[0] ?? MISSED;
};
