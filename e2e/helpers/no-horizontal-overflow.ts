/**
 * @requirement REQ-147 — dashboard and /menu pages fit small screens.
 *
 * Measures sideways overflow the way a person would meet it. The dashboard's
 * <main> has overflow-x:hidden as a safety net, so the page itself never
 * scrolls sideways; what matters is whether the content inside <main> is wider
 * than <main>. Elements that scroll inside their own box (tables, tab lists)
 * clip their overflow and do not count.
 */
import type { Page } from '@playwright/test';

export interface OverflowReport {
  readonly viewportWidth: number;
  /** document scrollWidth beyond the viewport, 0 when it fits. */
  readonly pageOverflow: number;
  /** widest <main> content beyond <main>'s own width, 0 when it fits. */
  readonly mainOverflow: number;
  /** a short description of the widest offender, for the failure message. */
  readonly offender: string | null;
}

export async function measureOverflow(
  page: Page,
  scopeSelector = 'main'
): Promise<OverflowReport> {
  return page.evaluate((scope) => {
    const doc = document.documentElement;
    const viewportWidth = window.innerWidth;
    const pageOverflow = Math.max(0, doc.scrollWidth - viewportWidth);
    const root = document.querySelector(scope);
    let mainOverflow = 0;
    let offender: string | null = null;
    if (root) {
      const limit = root.clientWidth;
      const rootLeft = root.getBoundingClientRect().left;
      for (const el of Array.from(root.querySelectorAll('*'))) {
        // Skip anything inside a box that scrolls or clips by itself.
        let clipped = false;
        for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
          const ox = getComputedStyle(p).overflowX;
          if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') {
            clipped = true;
            break;
          }
        }
        if (clipped) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const over = Math.ceil(r.right - rootLeft - limit);
        if (over > mainOverflow) {
          mainOverflow = over;
          const cls = (el.getAttribute('class') ?? '').slice(0, 60);
          offender = `${el.tagName.toLowerCase()}.${cls}`;
        }
      }
    }
    return { viewportWidth, pageOverflow, mainOverflow, offender };
  }, scopeSelector);
}

/** True when the page and its content fit, allowing 1px of rounding. */
export function fits(report: OverflowReport): boolean {
  return report.pageOverflow <= 1 && report.mainOverflow <= 1;
}
