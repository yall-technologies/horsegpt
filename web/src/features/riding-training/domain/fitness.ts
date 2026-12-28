/** What a fitness session is saved under in the log, so we can tell which ones are done. */
export const fitnessWhat = (program: string, s: { day: number; title: string }) => `${program}, day ${s.day}: ${s.title}`;
