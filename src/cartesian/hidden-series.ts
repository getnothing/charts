'use client';

import { useState } from 'react';

export interface HiddenSeries {
  /** Whether the series with this key is toggled off. Never all of them: the last visible one stays on. */
  isHidden: (key: string) => boolean;
  /** Toggles the series at this position, unless it is the last visible one. */
  toggle: (index: number) => void;
}

/**
 * The series toggled off in the legend (ADR-022 §4), kept by key: a series keeps its state when the series list changes
 * around it. At least one series stays visible.
 */
export function useHiddenSeries(keys: readonly string[]): HiddenSeries {
  const [hiddenKeys, setHiddenKeys] = useState<ReadonlySet<string>>(() => new Set());
  return {
    isHidden: (key) => hiddenKeys.has(key) && keys.some((other) => !hiddenKeys.has(other)),
    toggle: (index) => {
      const key = keys[index];
      if (key === undefined) return;
      setHiddenKeys((current) => {
        const next = new Set(current);
        if (next.has(key)) next.delete(key);
        else if (keys.some((other) => other !== key && !next.has(other))) next.add(key);
        return next;
      });
    },
  };
}
