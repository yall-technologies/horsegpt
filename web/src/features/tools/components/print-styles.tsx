// Print only the part of the page marked data-print (the stall card, arena drawing or QR code).
// Everything else (menus, buttons, forms) is hidden on paper.
export function PrintStyles() {
  return (
    <style>{`@media print {
  body * { visibility: hidden !important; }
  [data-print], [data-print] * { visibility: visible !important; }
  [data-print] { position: absolute; left: 0; top: 0; width: 100%; border: 0 !important; box-shadow: none !important; }
  [data-noprint] { display: none !important; }
  @page { margin: 12mm; }
}`}</style>
  );
}
