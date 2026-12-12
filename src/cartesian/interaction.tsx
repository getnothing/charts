'use client';

import { RovingFocusGroup, RovingFocusItem, useCallbackRef } from '@getnothing/ui/primitives';
import type { Measurable } from '@getnothing/ui/primitives';
import { memo, useMemo, useRef, useState } from 'react';
import type { FocusEvent, KeyboardEvent, PointerEvent, RefObject } from 'react';

import { MARKER_RADIUS, markerPath } from './patterns.ts';
import type { MarkerShape } from './patterns.ts';
import { isPointKey, movePoint, nearestColumn, pointName, reachable, summarize } from './points.ts';
import type { Box, Cell, PointGrid } from './points.ts';

/** Where each point sits in the drawing, in px. */
export interface PointPositions {
  /** The axis the columns run along: `x`, or `y` when they run down the plot (horizontal bars). */
  axis?: 'x' | 'y' | undefined;
  /** Where each column sits along that axis: the pointer goes to the nearest one. */
  columns: readonly number[];
  /** Where a point sits, or null when its series has no value there: the tooltip points at it. */
  point: (cell: Cell) => { x: number; y: number } | null;
  /**
   * The bar of a point, for bar charts: the bar is its focus target, instead of a circle at the point, and the
   * pointer picks the bar nearest to it. The chart draws its own cursor.
   */
  bar?: ((cell: Cell) => Box | null) | undefined;
}

const same = (a: Cell | null, b: Cell | null): boolean =>
  a === b || (a !== null && b !== null && a.series === b.series && a.column === b.column);

/** ui's ring offset: the focus target is this much larger than the marker or the bar, so the ring clears it. */
const RING_OFFSET = 2;
/** The focus target is a little larger than a marker, so the ring clears it. */
const POINT_RADIUS = MARKER_RADIUS + RING_OFFSET;

/** How far a position is from a box, in px: 0 inside it. */
const distanceTo = (box: Box, x: number, y: number): number =>
  Math.hypot(Math.max(box.x - x, 0, x - (box.x + box.width)), Math.max(box.y - y, 0, y - (box.y + box.height)));

export interface PointState {
  /** The point under the pointer, else the focused one, while it is reachable. */
  active: Cell | null;
  /** The last active point: what the tooltip shows, also while it exits. */
  shown: Cell | null;
  /** Whether the tooltip shows: a point is active and Escape has not hidden it since. */
  open: boolean;
  /** The point under the pointer: a move to another point shows the tooltip again after Escape. */
  hover: (cell: Cell | null) => void;
  focus: (cell: Cell | null) => void;
  /** Forgets the hovered point: the keyboard takes over until the pointer moves again. */
  release: () => void;
  /** Hides the tooltip, on Escape: the tooltip's layer calls it, whether hover or focus opened it (WCAG 1.4.13). */
  dismiss: () => void;
  /** Put on the points' layer: the tooltip's anchor is measured from its SVG. */
  layerRef: RefObject<SVGGElement | null>;
  /** The active point in the page, for the tooltip. A new object when the point or the layout moves. */
  anchor: Measurable | null;
}

/**
 * The state the points and the tooltip share: hover and focus open the same tooltip, at the point under the pointer,
 * else the focused one (ADR-022 §4). The latest input wins: a key that moves between points forgets the hovered one,
 * and the next pointer move hovers again.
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

  const point = shown === null ? null : positions.point(shown);
  const x = point?.x;
  const y = point?.y;
  const anchor = useMemo<Measurable | null>(
    () =>
      x === undefined || y === undefined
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
    release: () => setHovered(null),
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
const round = (value: number): number => Math.round(value * 100) / 100;

/**
 * The interaction layer of the plot (ADR-022 §4), drawn over the marks:
 * - the pointer area: hovering opens the tooltip at the nearest x value, on the series nearest the pointer (on bars,
 *   the bar nearest the pointer);
 * - a cursor line and the active points, for hover and focus alike (bar charts draw their own cursor, under the bars);
 * - the data points, one tab stop with ui's `RovingFocus`. Left and Right move along x, Home and End go to the first
 *   and last point, Up and Down move between series; Escape hides the tooltip (the tooltip's layer listens for it).
 *   Each point is named with its x value and every visible series' value there, and described by its series' label.
 */
export function ChartPoints({ grid, positions, state, plot, width, markers, label, formatValue }: ChartPointsProps) {
  const { active, layerRef } = state;
  // In DOM order: series by series, then x. The first one is the tab stop until a point is focused.
  const names = new Map<number, string>();
  const targets = grid.series.flatMap((entry, series) =>
    grid.columns.flatMap((__, column): PointTarget[] => {
      const cell = { series, column };
      const point = positions.point(cell);
      const box = positions.bar ? positions.bar(cell) : undefined;
      if (!reachable(grid, cell) || point === null || box === null) return [];
      // One name per x value, shared by the points of every series there: the series tells them apart.
      let name = names.get(column);
      if (name === undefined) {
        name = pointName(summarize(grid, column), formatValue);
        names.set(column, name);
      }
      return [{ cell, x: point.x, y: point.y, box, name, series: entry.label }];
    }),
  );
  const across = positions.axis === 'y';

  const handlePointerMove = (event: PointerEvent<SVGGElement>) => {
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    const frame = svg.getBoundingClientRect();
    const scale = frame.width > 0 ? width / frame.width : 1;
    const pointerX = (event.clientX - frame.left) * scale;
    const pointerY = (event.clientY - frame.top) * scale;
    const column = nearestColumn(positions.columns, across ? pointerY : pointerX);
    if (column === undefined) return state.hover(null);
    // The series nearest the pointer, among those with a value at this x: its bar, else its point across the axis.
    let nearest: Cell | null = null;
    let distance = Infinity;
    for (let series = 0; series < grid.series.length; series++) {
      const cell = { series, column };
      if (!reachable(grid, cell)) continue;
      const box = positions.bar?.(cell);
      const point = positions.point(cell);
      let away = Infinity;
      if (box) away = distanceTo(box, pointerX, pointerY);
      else if (point) away = Math.abs(across ? point.x - pointerX : point.y - pointerY);
      if (away < distance) [nearest, distance] = [cell, away];
    }
    state.hover(nearest);
  };

  // Stable, so the memoized points do not render again when only the hovered point changes; they call the latest.
  const handleKeyDown = useCallbackRef((event: KeyboardEvent<Element>, from: Cell) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const key = event.key;
    if (!isPointKey(key)) return;
    // Prevented: RovingFocus's own one-dimensional arrow handling does not run.
    event.preventDefault();
    // The keyboard wins over a pointer resting on the plot.
    state.release();
    const to = movePoint(grid, from, key);
    if (same(to, from)) return;
    event.currentTarget.parentElement?.querySelector<SVGElement>(`[data-point="${pointKey(to)}"]`)?.focus();
  });
  const handleFocus = useCallbackRef((cell: Cell) => state.focus(cell));
  const handleBlur = useCallbackRef((event: FocusEvent<SVGGElement>) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !event.currentTarget.contains(next)) state.focus(null);
  });

  // Lines: a cursor along the columns' axis and a larger marker per series. Bar charts draw their own cursor.
  const activeX = active === null || positions.bar ? undefined : positions.columns[active.column];
  const activePoints = activeX === undefined || active === null ? [] : summarize(grid, active.column).entries;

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
            const point = positions.point({ series, column: active?.column ?? 0 });
            return point === null ? null : (
              <g key={series} className="nt-chart-series" data-series={color}>
                <path
                  className="nt-chart-active-point"
                  d={markerPath(markers[series] ?? 'circle', point.x, point.y, MARKER_RADIUS + 1)}
                />
              </g>
            );
          })}
        </g>
      )}
      <PointTargets
        targets={targets}
        label={label}
        onFocusPoint={handleFocus}
        onKeyDownPoint={handleKeyDown}
        onBlur={handleBlur}
      />
    </g>
  );
}

/** A focusable data point, as drawn. */
interface PointTarget {
  cell: Cell;
  x: number;
  y: number;
  /** The bar, on bar charts: the target covers it. */
  box?: Box | undefined;
  /** Shared by the points at this x. */
  name: string;
  /** The series' label: what tells apart the points at one x. */
  series: string;
}

interface PointTargetsProps {
  targets: readonly PointTarget[];
  label: string;
  onFocusPoint: (cell: Cell) => void;
  onKeyDownPoint: (event: KeyboardEvent<Element>, cell: Cell) => void;
  onBlur: (event: FocusEvent<SVGGElement>) => void;
}

const sameBox = (a: Box | undefined, b: Box | undefined): boolean =>
  a === b ||
  (a !== undefined && b !== undefined && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

const sameTarget = (a: PointTarget, b: PointTarget | undefined): boolean =>
  b !== undefined &&
  same(a.cell, b.cell) &&
  a.x === b.x &&
  a.y === b.y &&
  sameBox(a.box, b.box) &&
  a.name === b.name &&
  a.series === b.series;

/**
 * The focusable points, memoized: hovering changes the active point many times a second, and a long series has a
 * thousand points. They render again only when they move, change name or appear; the handlers are stable.
 */
const PointTargets = memo(
  function PointTargets({ targets, label, onFocusPoint, onKeyDownPoint, onBlur }: PointTargetsProps) {
    return targets.length > 0 ? (
      <RovingFocusGroup asChild loop={false}>
        <g className="nt-chart-points" role="group" aria-label={label} onBlur={onBlur}>
          {targets.map(({ cell, x, y, box, name, series }) => (
            <RovingFocusItem
              key={pointKey(cell)}
              asChild
              tabStopId={pointKey(cell)}
              onFocus={() => onFocusPoint(cell)}
              // On the item, not the circle: its own arrow handling runs only when this one did not prevent it.
              onKeyDown={(event) => onKeyDownPoint(event, cell)}
            >
              {box ? (
                <rect
                  className="nt-chart-point"
                  data-point={pointKey(cell)}
                  role="img"
                  aria-label={name}
                  aria-description={series}
                  x={round(box.x - RING_OFFSET)}
                  y={round(box.y - RING_OFFSET)}
                  width={round(box.width + RING_OFFSET * 2)}
                  height={round(box.height + RING_OFFSET * 2)}
                />
              ) : (
                <circle
                  className="nt-chart-point"
                  data-point={pointKey(cell)}
                  role="img"
                  aria-label={name}
                  aria-description={series}
                  cx={x}
                  cy={y}
                  r={POINT_RADIUS}
                />
              )}
            </RovingFocusItem>
          ))}
        </g>
      </RovingFocusGroup>
    ) : null;
  },
  (previous, next) =>
    previous.label === next.label &&
    previous.onFocusPoint === next.onFocusPoint &&
    previous.onKeyDownPoint === next.onKeyDownPoint &&
    previous.onBlur === next.onBlur &&
    previous.targets.length === next.targets.length &&
    previous.targets.every((target, index) => sameTarget(target, next.targets[index])),
);
