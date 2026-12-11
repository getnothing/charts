'use client';

import { useCallback, useState } from 'react';

/** The width charts with axes render at on the server, and before the first measure (ADR-022 §2). */
export const DEFAULT_WIDTH = 640;

/**
 * The content width of the element the returned ref is put on, measured with `ResizeObserver` once it is in the
 * document, so tick text is laid out for the real width instead of being stretched. Undefined until the first
 * measure: the server and the hydrating render agree on `DEFAULT_WIDTH`.
 */
export function useWidth(): [width: number | undefined, ref: (node: HTMLElement | null) => (() => void) | undefined] {
  const [width, setWidth] = useState<number | undefined>(undefined);
  const ref = useCallback((node: HTMLElement | null) => {
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const measured = Math.round(entry?.contentRect.width ?? 0);
      // A hidden container measures 0: keep the last layout rather than collapse the chart.
      if (measured > 0) setWidth(measured);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [width, ref];
}
