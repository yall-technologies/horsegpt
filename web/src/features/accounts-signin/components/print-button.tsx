"use client";

// Print the card, or save it as a PDF from the print screen (keep it on the phone for no-signal show grounds).
export function PrintButton() {
  return <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print or save as PDF</button>;
}
