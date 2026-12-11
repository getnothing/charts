'use client';

import { Button } from '@getnothing/ui';
import { useId } from 'react';
import type { ReactNode } from 'react';

export interface LegendItem {
  label: string;
  /** Toggled off: its series dims to 30 % and leaves the tooltip, the keyboard and the points' names. */
  hidden: boolean;
  /** What the series looks like in the plot: its colour and its pattern. Decorative. */
  swatch: ReactNode;
}

export interface ChartLegendProps {
  items: readonly LegendItem[];
  onToggle: (index: number) => void;
  /** Names the list of series. */
  label: string;
  /** Says why the last visible series cannot be turned off: its button's description. */
  lastVisibleLabel: string;
}

/**
 * The legend (ADR-022 §4): one ui `Button` per series with `aria-pressed`, pressed while the series shows, toggled
 * with a click, Enter or Space. The last visible series stays on: its button is `aria-disabled`, still focusable,
 * and described by the reason. The list wraps.
 */
export function ChartLegend({ items, onToggle, label, lastVisibleLabel }: ChartLegendProps) {
  const reasonId = `${useId()}-reason`;
  const visible = items.filter((item) => !item.hidden).length;
  return (
    <div className="nt-chart-legend">
      <ul className="nt-chart-legend-list" aria-label={label}>
        {items.map((item, index) => {
          const locked = !item.hidden && visible === 1;
          return (
            <li key={index} className="nt-chart-legend-item">
              <Button
                variant="ghost"
                tone="neutral"
                size="sm"
                className="nt-chart-legend-button"
                aria-pressed={!item.hidden}
                disabled={locked}
                focusableWhenDisabled
                aria-describedby={locked ? reasonId : undefined}
                data-hidden={item.hidden ? '' : undefined}
                startIcon={item.swatch}
                onClick={() => onToggle(index)}
              >
                {item.label}
              </Button>
            </li>
          );
        })}
      </ul>
      {/* Referenced by aria-describedby, which reads hidden text: never shown, never read on its own. */}
      <span id={reasonId} hidden>
        {lastVisibleLabel}
      </span>
    </div>
  );
}
