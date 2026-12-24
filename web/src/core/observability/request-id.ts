/** One number per visit to the site. The proxy makes it; the logs, the error reports and the database all carry it. */
export const REQUEST_ID_HEADER = "x-request-id";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const isRequestId = (s: unknown): s is string => typeof s === "string" && UUID.test(s);
