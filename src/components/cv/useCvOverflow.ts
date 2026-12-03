import type React from 'react';
import { useLayoutEffect, useState } from 'react';

export interface CvBlock {
  /** Stable key, unused beyond keeping array positions self-documenting. */
  key: string;
  /** Human-readable label surfaced in the overflow warning. */
  label: string;
}

export interface CvOverflow {
  overflowing: boolean;
  /** How far .doc-page's own height runs past one A4 page, in px. */
  overflowPx: number;
  /** Labels of the blocks that (partially or fully) run past the page end. */
  labels: string[];
  /** Where the page end falls, in px from .doc-page's top — for drawing the boundary line. */
  pageEndPx: number;
}

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;

const NO_OVERFLOW: CvOverflow = { overflowing: false, overflowPx: 0, labels: [], pageEndPx: 0 };

function sameOverflow(a: CvOverflow, b: CvOverflow): boolean {
  return (
    a.overflowing === b.overflowing &&
    a.overflowPx === b.overflowPx &&
    a.pageEndPx === b.pageEndPx &&
    a.labels.join('|') === b.labels.join('|')
  );
}

/**
 * Measures .doc-page's own rendered height against one physical A4 page, at
 * the same width-based scale `pagesToTextPdf` uses to draw it — so "fits"
 * here means the real export won't clip it either. Earlier this compared
 * each column's content against a budget relative to its own first block's
 * offsetTop, which for the CV also includes the header above aside/main
 * (unlike the cover letter's blocks, where the header is itself the first
 * block): that let a page run a full header's height too long before being
 * flagged. Comparing .doc-page's total height directly sidesteps that.
 * House style keeps CVs to one page, so a block that doesn't fit should be
 * shortened, not moved — this only ever flags overflow, never paginates.
 */
export function useCvOverflow(
  docPageRef: React.RefObject<HTMLElement | null>,
  asideRef: React.RefObject<HTMLElement | null>,
  mainRef: React.RefObject<HTMLElement | null>,
  aside: CvBlock[],
  main: CvBlock[],
  enabled: boolean,
): CvOverflow {
  const [overflow, setOverflow] = useState<CvOverflow>(NO_OVERFLOW);

  useLayoutEffect(() => {
    if (!enabled) {
      setOverflow((prev) => (sameOverflow(prev, NO_OVERFLOW) ? prev : NO_OVERFLOW));
      return;
    }
    const docPage = docPageRef.current;
    const asideEl = asideRef.current;
    const mainEl = mainRef.current;
    if (!docPage || !asideEl || !mainEl) return;

    const k = A4_WIDTH_MM / docPage.offsetWidth; // mm per px, same basis pagesToTextPdf scales by
    const onePageHeightPx = A4_HEIGHT_MM / k;
    const overflowPx = Math.round(Math.max(0, docPage.offsetHeight - onePageHeightPx));

    const collectLabels = (container: HTMLElement, blocks: CvBlock[]) => {
      const children = Array.from(container.children) as HTMLElement[];
      const labels: string[] = [];
      blocks.forEach((block, i) => {
        const el = children[i];
        if (el && el.offsetTop + el.offsetHeight > onePageHeightPx) labels.push(block.label);
      });
      return labels;
    };

    const pageEndPx = Math.round(onePageHeightPx);
    const next: CvOverflow =
      overflowPx > 0
        ? {
            overflowing: true,
            overflowPx,
            labels: [...collectLabels(asideEl, aside), ...collectLabels(mainEl, main)],
            pageEndPx,
          }
        : { ...NO_OVERFLOW, pageEndPx };

    setOverflow((prev) => (sameOverflow(prev, next) ? prev : next));
  }, [enabled, docPageRef, asideRef, mainRef, aside, main]);

  return overflow;
}
