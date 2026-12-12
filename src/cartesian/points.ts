// The data points of a cartesian chart as the interaction layer sees them (ADR-022 §4): a grid of series × columns,
// where a column is one x value in x order. Pure, so the keyboard model is tested without a DOM.

/** One point: a series and a column, both by position. */
export interface Cell {
  series: number;
  column: number;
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
   * The series are stacked, the first at the bottom: Up and Down follow the stack, Up to the series drawn above (the
   * next one). Otherwise Up goes to the previous series and Down to the next, in series order.
   */
  stacked?: boolean | undefined;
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
 * the stack when the series are stacked. A key with nowhere to go keeps the point: the plot never wraps around.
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
  const inColumn = (series: number): Cell => ({ series, column: from.column });
  // Series order, or the stack's: the first series is at the bottom, so Up goes to the next one.
  const previous = () => scan(from.series - 1, -1, grid.series.length, inColumn);
  const next = () => scan(from.series + 1, 1, grid.series.length, inColumn);
  const target = {
    ArrowLeft: () => scan(from.column - 1, -1, columns, inSeries),
    ArrowRight: () => scan(from.column + 1, 1, columns, inSeries),
    Home: () => scan(0, 1, columns, inSeries),
    End: () => scan(columns - 1, -1, columns, inSeries),
    ArrowUp: grid.stacked ? next : previous,
    ArrowDown: grid.stacked ? previous : next,
  }[key]();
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
