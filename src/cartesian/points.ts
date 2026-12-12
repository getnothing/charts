// The data points of a cartesian chart as the interaction layer sees them (ADR-022 §4): a grid of series × columns,
// where a column is one x value in x order. Pure, so the keyboard model is tested without a DOM.

/** One point: a series and a column, both by position. */
export interface Cell {
  series: number;
  column: number;
}

/** A box in the drawing, in px. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PointSeries {
  label: string;
  /** The colour token of the series, `--nt-chart-<n>`. */
  color: number;
  /** One value per column, in x order: null for a gap. */
  values: readonly (number | null)[];
  /** Toggled off in the legend: dimmed, skipped by the keyboard and left out of names and the tooltip. */
  hidden: boolean;
}

export interface PointGrid {
  series: readonly PointSeries[];
  /** The x value of each column, formatted for people. */
  columns: readonly string[];
  /**
   * The series are stacked from zero, the first one nearest to it: Up and Down follow the drawing, Up to the series
   * drawn above. Negative values stack down from zero, under the positive ones. Otherwise Up goes to the previous
   * series and Down to the next, in series order.
   */
  stacked?: boolean | undefined;
  /**
   * The columns run down the plot (horizontal bars): Up and Down move along them, Left and Right between series: in
   * series order, or on a stack to the one drawn on the left and on the right.
   */
  horizontal?: boolean | undefined;
}

/** The keys of the keyboard model, and what each does. */
export type PointKey = 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End' | 'ArrowUp' | 'ArrowDown';

const POINT_KEYS: ReadonlySet<string> = new Set<PointKey>([
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'ArrowUp',
  'ArrowDown',
]);

/** Whether a key moves between points. */
export const isPointKey = (key: string): key is PointKey => POINT_KEYS.has(key);

/** Whether this cell is a point someone can reach: its series is visible and has a value there. */
export function reachable(grid: PointGrid, { series, column }: Cell): boolean {
  const entry = grid.series[series];
  return entry !== undefined && !entry.hidden && typeof entry.values[column] === 'number';
}

/**
 * Where a key moves from a point. Left and Right go along x in the same series, over its gaps; Home and End go to its
 * first and last point; Up and Down go to the previous and next visible series with a value at this x, or up and down
 * the stack when the series are stacked. When the columns run down the plot, Up and Down move along them and Left and
 * Right between series. A key with nowhere to go keeps the point: the plot never wraps around.
 */
export function movePoint(grid: PointGrid, from: Cell, key: PointKey): Cell {
  /** The first reachable cell from `start`, stepping by `step` while `index` stays below `end`. */
  const scan = (start: number, step: 1 | -1, end: number, at: (index: number) => Cell): Cell | undefined => {
    for (let index = start; index >= 0 && index < end; index += step) {
      const cell = at(index);
      if (reachable(grid, cell)) return cell;
    }
    return undefined;
  };
  const columns = grid.columns.length;
  const inSeries = (column: number): Cell => ({ series: from.series, column });
  // Series order, or the stack's as drawn, from its low end: negative values from the last to the first, then the
  // others from the first to the last.
  let order = grid.series.map((_, index) => index);
  if (grid.stacked) {
    const negative = (index: number) => (grid.series[index]?.values[from.column] ?? 0) < 0;
    order = [...order.filter(negative).reverse(), ...order.filter((index) => !negative(index))];
  }
  const inColumn = (at: number): Cell => ({ series: order[at] ?? -1, column: from.column });
  const place = order.indexOf(from.series);
  const previous = () => scan(place - 1, -1, order.length, inColumn);
  const next = () => scan(place + 1, 1, order.length, inColumn);
  const along = {
    back: () => scan(from.column - 1, -1, columns, inSeries),
    forth: () => scan(from.column + 1, 1, columns, inSeries),
  };
  const moves: Record<PointKey, () => Cell | undefined> = {
    Home: () => scan(0, 1, columns, inSeries),
    End: () => scan(columns - 1, -1, columns, inSeries),
    ...(grid.horizontal
      ? { ArrowUp: along.back, ArrowDown: along.forth, ArrowLeft: previous, ArrowRight: next }
      : {
          ArrowLeft: along.back,
          ArrowRight: along.forth,
          ArrowUp: grid.stacked ? next : previous,
          ArrowDown: grid.stacked ? previous : next,
        }),
  };
  const target = moves[key]();
  return target ?? from;
}

/** The first point of the first visible series that has one: the plot's tab stop until a point is focused. */
export function firstPoint(grid: PointGrid): Cell | undefined {
  for (let series = 0; series < grid.series.length; series++)
    for (let column = 0; column < grid.columns.length; column++)
      if (reachable(grid, { series, column })) return { series, column };
  return undefined;
}

/** What a column says: its x value, then each visible series that has a value there, in series order. */
export interface ColumnSummary {
  x: string;
  entries: { series: number; label: string; color: number; value: number }[];
}

export function summarize(grid: PointGrid, column: number): ColumnSummary {
  return {
    x: grid.columns[column] ?? '',
    entries: grid.series.flatMap((entry, series) => {
      const value = entry.values[column];
      return !entry.hidden && typeof value === 'number'
        ? [{ series, label: entry.label, color: entry.color, value }]
        : [];
    }),
  };
}

/** The accessible name of a point: "March: Revenue 1,200; Costs 800" (ADR-022 §4). */
export function pointName(summary: ColumnSummary, formatValue: (value: number) => string): string {
  const values = summary.entries.map(({ label, value }) => `${label} ${formatValue(value)}`).join('; ');
  return values ? `${summary.x}: ${values}` : summary.x;
}

/** The column whose x position is nearest to a position, in px: positions are in x order. */
export function nearestColumn(positions: readonly number[], at: number): number | undefined {
  let low = 0;
  let high = positions.length - 1;
  if (high < 0) return undefined;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((positions[middle] ?? 0) < at) low = middle + 1;
    else high = middle;
  }
  const after = positions[low] ?? 0;
  const before = positions[low - 1];
  return before !== undefined && at - before <= after - at ? low - 1 : low;
}
