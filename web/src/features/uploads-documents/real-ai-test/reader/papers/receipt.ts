import type { Paper } from "../shape";

/** A store or vet receipt: when, and how much. */
export const receipt: Paper = {
  id: "receipt", name: "a receipt or an invoice for something bought",
  title: /receipt|invoice/, titleWords: /receipt|invoice|sales|store|feed|\b(?:tack|vet|clinic|hospital|and|the|supply|farm)\b/g,
  otherLabels: /^(?:sub ?total|tax|cash|change|card|item|qty|price|sold|customer)\b/,
  fields: [
    { key: "date", type: "date", ask: "the date of the sale", label: /\bdate\b/, notLabel: /due|deliver|next/ },
    { key: "total", type: "number", ask: "the total paid", label: /\btotal\b|amount paid|balance paid/, notLabel: /sub ?-?total|tax/ },
  ],
};
