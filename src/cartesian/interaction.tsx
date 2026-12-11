'use client';

import { RovingFocusGroup, RovingFocusItem } from '@getnothing/ui/primitives';
import type { Measurable } from '@getnothing/ui/primitives';
import { useMemo, useRef, useState } from 'react';
import type { FocusEvent, KeyboardEvent, PointerEvent, RefObject } from 'react';

import { MARKER_RADIUS, markerPath } from './patterns.ts';
import type { MarkerShape } from './patterns.ts';
import { isPointKey, movePoint, nearestColumn, pointName, reachable, summarize } from './points.ts';
import type { Cell, PointGrid } from './points.ts';

/** Where each point sits in the drawing, in px. */
export interface PointPositions {
  /** The x position of each column. */
  x: readonly number[];
  /** The y position of a point, or null when its series has no value there. */
  y: (cell: Cell) => number | null;
}

const same = (a: Cell | null, b: Cell | null): boolean =>
  a === b || (a !== null && b !== null && a.series === b.series && a.column === b.column);

/** The focus target is a little larger than a marker, so the ring clears it: ui's ring offset, 2px. */
const POINT_RADIUS = MARKER_RADIUS + 2;

export interface PointState {
  /** The point under the pointer, else the focused one, while it is reachable. */
  active: Cell | null;
  /** The last active point: what the tooltip shows, also while it exits. */
  shown: Cell | null;
  /** Whether the tooltip shows: a point is active and Escape has not hidden it since. */
  open: boolean;
  hover: (cell: Cell | null) => void;
  focus: (cell: Cell | null) => void;
  dismiss: () => void;
  /** Put on the points' layer: the tooltip's anchor is measured from its SVG. */
  layerRef: RefObject<SVGGElement | null>;
  /** The active point in the page, for the tooltip. A new object when the point or the layout moves. */
  anchor: Measurable | null;
}

/**
 * The state the points and the tooltip share: hover and focus open the same tooltip, at the point under the pointer,
 * else the focused one (ADR-022 §4).
 */
export function usePointState(grid: PointGrid, positions: PointPositions, width: number): PointState {
  const [hovered, setHovered] = useState<Cell | null>(null);
  const [focused, setFocused] = useState<Cell | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const live = hovered ?? focused;
  const active = live !== null && reachable(grid, live) ? live : null;
  // Adjusted while rendering, not in an effect: the tooltip keeps its last content while it exits.
  const [shown, setShown] = useState<Cell | null>(active);
  if (active !== null && !same(active, shown)) setShown(active);
  const layerRef = useRef<SVGGElement | null>(null);

  const x = shown === null ? undefined : positions.x[shown.column];
  const y = shown === null ? null : positions.y(shown);
  const anchor = useMemo<Measurable | null>(
    () =>
      x === undefined || y === null
        ? null
        : {
            getBoundingClientRect() {
              const svg = layerRef.current?.ownerSVGElement;
              const box = svg?.getBoundingClientRect() ?? new DOMRect();
              // Before the first measure the drawing may be scaled down to fit its container.
              const scale = box.width > 0 ? box.width / width : 1;
              return new DOMRect(box.left + x * scale, box.top + y * scale, 0, 0);
            },
          },
    [x, y, width],
  );

  return {
    active,
    shown,
    open: active !== null && !dismissed,
    hover: (cell) => {
      if (same(cell, hovered)) return;
      setHovered(cell);
      if (cell) setDismissed(false);
    },
    focus: (cell) => {
      setFocused(cell);
      setDismissed(false);
    },
    dismiss: () => setDismissed(true),
    layerRef,
    anchor,
  };
}

export interface ChartPointsProps {
  grid: PointGrid;
  positions: PointPositions;
  state: PointState;
  /** The plot box, in px: the area the pointer is followed over. */
  plot: { left: number; top: number; right: number; bottom: number };
  /** The drawing's width, in px: pointer positions are scaled to it. */
  width: number;
  /** The marker shape of each series, for the active points. */
  markers: readonly MarkerShape[];
  /** Names the group of points. */
  label: string;
  formatValue: (value: number) => string;
}

const pointKey = ({ series, column }: Cell): string => `${series}-${column}`;

/**
 * The interaction layer of the plot (ADR-022 §4), drawn over the marks:
 * - the pointer area: hovering opens the tooltip at the nearest x value, on the series nearest the pointer;
 * - a cursor line and the active points, for hover and focus alike;
 * - the data points, one tab stop with ui's `RovingFocus`. Left and Right move along x, Home and End go to the first
 *   and last point, Up and Down move between series, Escape hides the tooltip. Each point is named with its x value
 *   and every visible series' value there.
 */
export function ChartPoints({ grid, positions, state, plot, width, markers, label, formatValue }: ChartPointsProps) {
  const { active, layerRef } = state;
  // In DOM order: series by series, then x. The first one is the tab stop until a point is focused.
  const cells = grid.series.flatMap((_, series) =>
    grid.columns.flatMap((__, column) => {
      const cell = { series, column };
      const y = positions.y(cell);
      const x = positions.x[column];
      return reachable(grid, cell) && y !== null && x !== undefined ? [{ cell, x, y }] : [];
    }),
  );
  // One name per x value, shared by the points of every series there.
  const names = new Map<number, string>();
  for (const { cell } of cells)
    if (!names.has(cell.column)) names.set(cell.column, pointName(summarize(grid, cell.column), formatValue));

  const handlePointerMove = (event: PointerEvent<SVGGElement>) => {
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const scale = box.width > 0 ? width / box.width : 1;
    const column = nearestColumn(positions.x, (event.clientX - box.left) * scale);
    if (column === undefined) return state.hover(null);
    // The series nearest the pointer, among those with a value at this x.
    const pointerY = (event.clientY - box.top) * scale;
    let nearest: Cell | null = null;
    let distance = Infinity;
    for (let series = 0; series < grid.series.length; series++) {
      const cell = { series, column };
      const y = reachable(grid, cell) ? positions.y(cell) : null;
      if (y !== null && Math.abs(y - pointerY) < distance) [nearest, distance] = [cell, Math.abs(y - pointerY)];
    }
    state.hover(nearest);
  };

  const handleKeyDown = (event: KeyboardEvent<Element>, from: Cell) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'Escape') {
      if (state.open) {
        state.dismiss();
        event.preventDefault();
      }
      return;
    }
    const key = event.key;
    if (!isPointKey(key)) return;
    // Prevented: RovingFocus's own one-dimensional arrow handling does not run.
    event.preventDefault();
    const to = movePoint(grid, from, key);
    if (same(to, from)) return;
    event.currentTarget.parentElement?.querySelector<SVGElement>(`[data-point="${pointKey(to)}"]`)?.focus();
  };

  const handleBlur = (event: FocusEvent<SVGGElement>) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !event.currentTarget.contains(next)) state.focus(null);
  };

  const activeX = active === null ? undefined : positions.x[active.column];
  const activePoints = active === null ? [] : summarize(grid, active.column).entries;

  return (
    <g
      className="nt-chart-interaction"
      ref={layerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => state.hover(null)}
    >
      <rect
        className="nt-chart-hit"
        x={plot.left}
        y={plot.top}
        width={Math.max(0, plot.right - plot.left)}
        height={Math.max(0, plot.bottom - plot.top)}
        aria-hidden="true"
      />
      {activeX === undefined ? null : (
        <g className="nt-chart-active" aria-hidden="true">
          <line className="nt-chart-cursor" x1={activeX} x2={activeX} y1={plot.top} y2={plot.bottom} />
          {activePoints.map(({ series, color }) => {
            const y = positions.y({ series, column: active?.column ?? 0 });
            return y === null ? null : (
              <g key={series} className="nt-chart-series" data-series={color}>
                <path
                  className="nt-chart-active-point"
                  d={markerPath(markers[series] ?? 'circle', activeX, y, MARKER_RADIUS + 1)}
                />
              </g>
            );
          })}
        </g>
      )}
      {cells.length > 0 ? (
        <RovingFocusGroup asChild loop={false}>
          <g className="nt-chart-points" role="group" aria-label={label} onBlur={handleBlur}>
            {cells.map(({ cell, x, y }) => (
              <RovingFocusItem
                key={pointKey(cell)}
                asChild
                tabStopId={pointKey(cell)}
                onFocus={() => state.focus(cell)}
                // On the item, not the circle: its own arrow handling runs only when this one did not prevent it.
                onKeyDown={(event) => handleKeyDown(event, cell)}
              >
                <circle
                  className="nt-chart-point"
                  data-point={pointKey(cell)}
                  role="img"
                  aria-label={names.get(cell.column)}
                  cx={x}
                  cy={y}
                  r={POINT_RADIUS}
                />
              </RovingFocusItem>
            ))}
          </g>
        </RovingFocusGroup>
      ) : null}
    </g>
  );
}
