import type React from 'react';
import { useLayoutEffect, useState } from 'react';
import { PAGE_CONTENT_HEIGHT_PX } from '../../utils/a4';

export interface CvBlock {
  /** Stable key, unused beyond keeping array positions self-documenting. */
  key: string;
  /** Human-readable label surfaced in the overflow warning. */
  label: string;
}

export interface CvOverflow {
  overflowing: boolean;
  /** How far the taller column's content runs past the A4 budget, in px. */
  overflowPx: number;
  /** Labels of the blocks that (partially or fully) run past the page end. */
  labels: string[];
  /** Where the page end falls, in px from .doc-page's top — for drawing the boundary line. */
  pageEndPx: number;
}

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
 * Measures the CV's two rendered columns (sidebar and main) against the A4
 * content budget. Both columns start at the same top (CSS grid row), so the
 * page overflows once either one's content runs past the budget — the same
 * page-break math `usePagedBlocks` uses for the cover letter, but only to
 * flag overflow, never to split the CV across pages: house style keeps CVs to
 * one page, so a block that doesn't fit should be shortened, not moved.
 */
export function useCvOverflow(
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
    const asideEl = asideRef.current;
    const mainEl = mainRef.current;
    if (!asideEl || !mainEl) return;

    const measure = (container: HTMLElement, blocks: CvBlock[]) => {
      const children = Array.from(container.children) as HTMLElement[];
      // offsetTop is relative to .doc-page's own border box, so the first
      // block already sits at its top padding — the budget starts there.
      const pageStart = children[0]?.offsetTop ?? 0;
      const budget = pageStart + PAGE_CONTENT_HEIGHT_PX;
      let bottom = pageStart;
      const labels: string[] = [];
      blocks.forEach((block, i) => {
        const el = children[i];
        if (!el) return;
        const elBottom = el.offsetTop + el.offsetHeight;
        bottom = Math.max(bottom, elBottom);
        if (elBottom > budget) labels.push(block.label);
      });
      return { bottom, budget, labels };
    };

    const a = measure(asideEl, aside);
    const m = measure(mainEl, main);
    const pageEndPx = Math.max(a.budget, m.budget);
    const overflowPx = Math.round(Math.max(0, a.bottom - pageEndPx, m.bottom - pageEndPx));
    const next: CvOverflow =
      overflowPx > 0
        ? { overflowing: true, overflowPx, labels: [...a.labels, ...m.labels], pageEndPx }
        : { ...NO_OVERFLOW, pageEndPx };

    setOverflow((prev) => (sameOverflow(prev, next) ? prev : next));
  }, [enabled, asideRef, mainRef, aside, main]);

  return overflow;
}
