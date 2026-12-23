const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day typed as YYYY-MM-DD. */
export const isRecordDate = (value: string) => {
  const day = new Date(`${value}T00:00:00Z`);
  return ISO_DATE.test(value) && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
};
