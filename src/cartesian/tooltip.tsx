'use client';

import { DismissableLayer, Popper, PopperAnchor, PopperContent, Presence } from '@getnothing/ui/primitives';
import type { Measurable } from '@getnothing/ui/primitives';
import type { ReactNode } from 'react';

import type { ColumnSummary } from './points.ts';

export interface ChartTooltipProps {
  open: boolean;
  /** Where the tooltip points: the active point, in the page. A new object moves it. */
  anchor: Measurable;
  /** The column it shows, kept while it exits: its x value and the value of each visible series there. */
  summary: ColumnSummary;
  /** The series of the active point: its row stands out. */
  activeSeries: number | undefined;
  formatValue: (value: number) => string;
  /** The swatch of a series, as in the legend. */
  swatch: (series: number) => ReactNode;
  /** Escape was pressed while it shows, wherever the focus is: hide it (WCAG 1.4.13). */
  onDismiss: () => void;
}

const keep = (event: { preventDefault: () => void }) => event.preventDefault();

/**
 * The tooltip (ADR-022 §4 and §5): ui's `Popper` with the Popover surface, the x value over one row per visible
 * series, values right-aligned in tabular numbers. Hover and focus open the same one. It is `aria-hidden`: the
 * focused point's name already says all of it. It exits in 50 ms (`--nt-chart-tooltip-exit-duration`).
 *
 * It is a ui `DismissableLayer` for Escape only, so Escape hides it also when hover opened it and the focus is
 * elsewhere, and a dialog around the chart stays open: only the top layer takes Escape. Pointer and focus outside
 * leave it be: the points' hover and focus drive it.
 */
export function ChartTooltip({
  open,
  anchor,
  summary,
  activeSeries,
  formatValue,
  swatch,
  onDismiss,
}: ChartTooltipProps) {
  return (
    <Popper>
      {/* Read on every render: the anchor changes identity only when the active point moves. */}
      <PopperAnchor virtualRef={{ current: anchor }} />
      <Presence present={open}>
        <DismissableLayer
          asChild
          onPointerDownOutside={keep}
          onFocusOutside={keep}
          onDismiss={onDismiss}
          // The layer sets pointer-events: auto; the tooltip never takes the pointer from the plot.
          style={{ pointerEvents: 'none' }}
        >
          <PopperContent
            side="top"
            sideOffset={10}
            collisionPadding={8}
            className="nt-popover-content nt-chart-tooltip"
            data-state={open ? 'open' : 'closed'}
            aria-hidden="true"
          >
            <div className="nt-chart-tooltip-title">{summary.x}</div>
            <div className="nt-chart-tooltip-rows">
              {summary.entries.map((entry) => (
                <div
                  key={entry.series}
                  className="nt-chart-tooltip-row"
                  data-active={entry.series === activeSeries ? '' : undefined}
                >
                  {swatch(entry.series)}
                  <span className="nt-chart-tooltip-label">{entry.label}</span>
                  <span className="nt-chart-tooltip-value">{formatValue(entry.value)}</span>
                </div>
              ))}
            </div>
          </PopperContent>
        </DismissableLayer>
      </Presence>
    </Popper>
  );
}
