// 297mm A4 height minus 10mm top + 10mm bottom print padding, converted at the
// same 794px/210mm scale the on-screen .doc-page width already uses. Shared by
// the cover letter's page-break preview and the CV's overflow warning so both
// agree on how much content fits one A4 page.
export const PAGE_CONTENT_HEIGHT_PX = 1040;

/** Converts a length in .doc-page's on-screen px to mm, at its 794px/210mm scale. */
export function pxToMm(px: number): number {
  return px * (25.4 / (794 / 210));
}
