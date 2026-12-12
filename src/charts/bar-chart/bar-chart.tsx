'use client';

import { cx } from '@getnothing/ui';
import { useId } from 'react';
import type { ComponentProps } from 'react';

import { barBox, barSpans, layoutBars } from '../../cartesian/bar-layout.ts';
import { ChartDataTable } from '../../cartesian/data-table.tsx';
import { SeriesFill, TILE } from '../../cartesian/fill-pattern.tsx';
import { CartesianFrame } from '../../cartesian/frame.tsx';
import { useHiddenSeries } from '../../cartesian/hidden-series.ts';
import { ChartPoints, usePointState } from '../../cartesian/interaction.tsx';
import type { PointPositions } from '../../cartesian/interaction.tsx';
import { ChartLegend } from '../../cartesian/legend.tsx';
import { fillPattern, patternsOn } from '../../cartesian/patterns.ts';
import { summarize } from '../../cartesian/points.ts';
import type { Box, Cell, PointGrid } from '../../cartesian/points.ts';
import { ChartTooltip } from '../../cartesian/tooltip.tsx';
import { DEFAULT_WIDTH, useWidth } from '../../cartesian/use-width.ts';

// A client component, like LineChart: it measures its container with ResizeObserver after hydration (ADR-022 §2).

/** The keys of `Datum` whose values are of type `Value`. */
type KeysOf<Datum, Value> = Extract<
  { [Key in keyof Datum]-?: Datum[Key] extends Value ? Key : never }[keyof Datum],
  string
>;

/** The categorical colour token of a series, `--nt-chart-1` to `--nt-chart-5` (ui's chart tokens, ADR-022 §3). */
export type BarChartColor = 1 | 2 | 3 | 4 | 5;
/** Which way the bars grow: up from the categories, or to the right of them. */
export type BarChartOrientation = 'vertical' | 'horizontal';

export interface BarChartSeries<Datum> {
  /** The field of each datum that holds this series' value: a number, or `null` for a gap. */
  key: KeysOf<Datum, number | null | undefined>;
  /** The series' name, for people. */
  label: string;
  /** The colour token that fills it; by default the series' position, from 1, starting over after 5. */
  color?: BarChartColor | undefined;
}

/**
 * When series get a fill pattern of their own (solid, diagonal hatch, dots, cross-hatch, vertical lines): with more
 * than one series (`auto`), always, or never. Colour is then never the only cue (WCAG 1.4.1).
 */
export type BarChartPatterns = 'auto' | 'always' | 'never';

/** The chart's own words, for people: translate them with the rest of the interface. */
export interface BarChartLabels {
  /** Names the legend's list of series. Defaults to `'Legend'`. */
  legend?: string | undefined;
  /** Says why the last visible series cannot be turned off. Defaults to `'At least one series stays visible.'`. */
  lastVisible?: string | undefined;
  /** Names the group of data points. Defaults to `'Data points'`. */
  points?: string | undefined;
  /** The data table's disclosure button. Defaults to `'Show data'`. */
  showData?: string | undefined;
  /** Header of the data table's category column. Defaults to the name of the `x` field. */
  x?: string | undefined;
}

export interface BarChartFormat {
  /** Options of the values, as `Intl.NumberFormat` takes them, e.g. `{ style: 'currency', currency: 'EUR' }`. */
  value?: Intl.NumberFormatOptions | undefined;
  /** Options of the categories: `Intl.DateTimeFormat`'s for dates (UTC unless `timeZone` says), `Intl.NumberFormat`'s for numbers. */
  x?: Intl.DateTimeFormatOptions | Intl.NumberFormatOptions | undefined;
}

export interface BarChartProps<Datum extends object> extends Omit<
  ComponentProps<'figure'>,
  'children' | 'title' | 'role' | 'aria-labelledby' | 'aria-describedby'
> {
  /** One object per category, in the order they are drawn. */
  data: readonly Datum[];
  /** The field that holds the category, in both orientations: strings, numbers or `Date`s, each in a band of its own. */
  x: KeysOf<Datum, Date | number | string>;
  /** The bars of each category, in order: stacked, the first is nearest to zero. Each gets its colour and fill from its position. */
  series: readonly BarChartSeries<Datum>[];
  /** Names the chart: shown above it and its accessible name. */
  title: string;
  /** Says what the chart shows or what to see in it: shown under the title and its accessible description. */
  description?: string | undefined;
  /**
   * Locale of the numbers and dates, as `Intl` takes it. Defaults to `'en-US'`, not the runtime's, so the server and
   * the browser render the same labels.
   */
  locale?: string | readonly string[] | undefined;
  /** `Intl` options of the values and of the categories. */
  format?: BarChartFormat | undefined;
  /** Height of the plot with the labels under it, in px. Give horizontal bars more when there are many categories. */
  height?: number | undefined;
  /** Which way the bars grow. Horizontal leaves room for long category names. */
  orientation?: BarChartOrientation | undefined;
  /**
   * Stacks the bars of each category, so the whole reads as their total; otherwise they stand side by side. Negative
   * values stack the other way from zero.
   */
  stacked?: boolean | undefined;
  /** When series get their own fill pattern. */
  patterns?: BarChartPatterns | undefined;
  /** The chart's own words: the legend, the points and the data table. */
  labels?: BarChartLabels | undefined;
}

/** A fixed default, like Sparkline's: the runtime's locale may differ between the server and the browser. */
const DEFAULT_LOCALE = 'en-US';

const DEFAULT_LABELS = {
  legend: 'Legend',
  lastVisible: 'At least one series stays visible.',
  points: 'Data points',
  showData: 'Show data',
} as const;

/** The side a bar grows to, by orientation: for a value from zero up, then for a negative one. */
const ENDS = { vertical: ['top', 'bottom'], horizontal: ['right', 'left'] } as const;

const isValue = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/**
 * A bar's box in coordinates of its own, moved along x so that a pattern tile is centred on it: tiles start at the
 * origin of what they fill, and a bar narrower than one could otherwise miss its marks.
 */
function centreTile({ x, width, ...box }: Box) {
  const shift = Math.round((((x + width / 2 - TILE / 2) % TILE) + TILE) * 100) / 100;
  return { ...box, width, x: Math.round((x - shift) * 100) / 100, transform: `translate(${shift})` };
}

/** Half a pixel off the integer grid, like the frame's grid lines: the line at zero covers the grid's. */
const crisp = (value: number): number => Math.round(value) + 0.5;

/**
 * Bars over categories, side by side or stacked, upright or lying down, on the cartesian frame with the interaction
 * layer of ADR-022 §4: a legend that toggles series, a keyboard target per bar, a tooltip on hover and focus, and a
 * "Show data" table. Bars grow from zero, square there and rounded at the other end by `--nt-chart-bar-radius`.
 */
export function BarChart<Datum extends object>({
  data,
  x,
  series,
  title,
  description,
  locale = DEFAULT_LOCALE,
  format,
  height = 240,
  orientation = 'vertical',
  stacked = false,
  patterns = 'auto',
  labels,
  className,
  ...props
}: BarChartProps<Datum>) {
  const id = useId();
  const [measured, plotRef] = useWidth();
  const { isHidden, toggle } = useHiddenSeries(series.map((entry) => entry.key));
  const text = { ...DEFAULT_LABELS, ...labels };
  const horizontal = orientation === 'horizontal';

  // By series and datum (in data order): the own value, then the bar's span. Stacked, a series sits on the ones before
  // it, hidden ones included, so toggling one moves nothing.
  const own = series.map((entry) =>
    data.map((datum): number | null => {
      const value: unknown = Reflect.get(datum, entry.key);
      return isValue(value) ? value : null;
    }),
  );
  const spans = barSpans(own, stacked);
  const categories = data.map((datum): unknown => Reflect.get(datum, x));
  const ends = spans.flatMap((row) => row.flatMap((span) => (span ? [span.end] : [])));
  const layout = layoutBars({
    categories,
    values: ends,
    width: measured ?? DEFAULT_WIDTH,
    height,
    orientation,
    locale,
    format,
  });
  const { plot } = layout;

  const patterned = patternsOn(patterns, series.length);
  const looks = series.map((entry, index) => {
    const fill = patterned ? fillPattern(index) : ('solid' as const);
    const pattern = `${id}-fill-${index}`;
    return {
      fill,
      color: entry.color ?? (index % 5) + 1,
      pattern,
      paint: fill === 'solid' ? 'currentColor' : `url(#${pattern})`,
    };
  });

  // The interaction layer sees columns: the categories in data order. Names, the tooltip and the table give each
  // series' own value, whatever the bar is stacked on.
  const columns = layout.order;
  const grid: PointGrid = {
    columns: columns.map((at) => layout.formatPoint(categories[at])),
    series: series.map((entry, index) => ({
      label: entry.label,
      color: looks[index]?.color ?? 1,
      hidden: isHidden(entry.key),
      values: columns.map((at) => own[index]?.[at] ?? null),
    })),
    stacked,
    horizontal,
  };
  const starts = columns.map((at) => layout.band(categories[at]) ?? 0);
  const boxes = series.map((_, index) =>
    columns.map((at, column): Box | null => {
      const span = spans[index]?.[at];
      const slot = stacked ? { index: 0, count: 1 } : { index, count: series.length };
      return span ? barBox(layout, starts[column] ?? 0, span, slot) : null;
    }),
  );
  const boxOf = ({ series: index, column }: Cell): Box | null => boxes[index]?.[column] ?? null;
  const positions: PointPositions = {
    axis: horizontal ? 'y' : 'x',
    columns: starts.map((start) => start + layout.bandwidth / 2),
    // The tooltip sits over the bar: at its middle when it stands, at its end when it lies down.
    point: (cell) => {
      const box = boxOf(cell);
      if (!box) return null;
      if (!horizontal) return { x: box.x + box.width / 2, y: box.y };
      const negative = (grid.series[cell.series]?.values[cell.column] ?? 0) < 0;
      return { x: negative ? box.x : box.x + box.width, y: box.y };
    },
    bar: boxOf,
  };
  const state = usePointState(grid, positions, layout.width);

  const swatch = (index: number) => {
    const look = looks[index];
    return look ? (
      <svg className="nt-chart-swatch" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
        <g className="nt-chart-series" data-series={look.color} data-fill={look.fill}>
          <rect width="12" height="12" rx="2" fill={look.paint} />
        </g>
      </svg>
    ) : null;
  };

  const legend =
    series.length > 1 ? (
      <ChartLegend
        items={series.map((entry, index) => ({
          label: entry.label,
          hidden: grid.series[index]?.hidden ?? false,
          swatch: swatch(index),
        }))}
        onToggle={toggle}
        label={text.legend}
        lastVisibleLabel={text.lastVisible}
      />
    ) : null;

  const tooltip =
    state.shown && state.anchor ? (
      <ChartTooltip
        open={state.open}
        anchor={state.anchor}
        summary={summarize(grid, state.shown.column)}
        activeSeries={state.active?.series}
        formatValue={layout.formatValue}
        swatch={swatch}
        onDismiss={state.dismiss}
      />
    ) : null;

  const table =
    columns.length > 0 ? (
      <ChartDataTable
        caption={title}
        xHeader={text.x ?? x}
        columns={series.map((entry) => entry.label)}
        label={text.showData}
        rows={() =>
          grid.columns.map((label, column) => ({
            x: label,
            values: grid.series.map((entry) => {
              const number = entry.values[column];
              return typeof number === 'number' ? layout.formatValue(number) : '';
            }),
          }))
        }
      />
    ) : null;

  // The active category: its band with half of the room on each side, so neighbours would touch.
  const activeStart = state.active ? starts[state.active.column] : undefined;
  const room = (layout.step - layout.bandwidth) / 2;
  const zero = crisp(layout.value(0));

  return (
    <CartesianFrame
      title={title}
      description={description}
      layout={layout}
      plotRef={plotRef}
      className={cx('nt-bar-chart', className)}
      data-orientation={orientation}
      data-stacked={stacked ? '' : undefined}
      data-measured={measured === undefined ? undefined : ''}
      data-empty={ends.length === 0 ? '' : undefined}
      data-patterns={patterned ? '' : undefined}
      legend={legend}
      overlay={tooltip}
      footer={table}
      {...props}
    >
      {activeStart === undefined ? null : (
        <rect
          className="nt-bar-chart-cursor"
          aria-hidden="true"
          x={horizontal ? plot.left : activeStart - room}
          y={horizontal ? activeStart - room : plot.top}
          width={horizontal ? plot.right - plot.left : layout.step}
          height={horizontal ? layout.step : plot.bottom - plot.top}
        />
      )}
      {/* Only with negative values: otherwise zero is the edge of the plot, and the frame has no axis lines. */}
      {ends.some((end) => end < 0) ? (
        <line
          className="nt-bar-chart-baseline"
          aria-hidden="true"
          x1={horizontal ? zero : plot.left}
          x2={horizontal ? zero : plot.right}
          y1={horizontal ? plot.top : zero}
          y2={horizontal ? plot.bottom : zero}
        />
      ) : null}
      <g className="nt-chart-marks" aria-hidden="true">
        {series.map((entry, index) => {
          const look = looks[index];
          return look ? (
            <g
              key={`${entry.key}-${index}`}
              className="nt-chart-series"
              data-series={look.color}
              data-fill={look.fill}
              data-hidden={grid.series[index]?.hidden ? '' : undefined}
            >
              {/* Declared in the series' group: `currentColor` in it is the series colour (ADR-003). */}
              {look.fill === 'solid' ? null : (
                <defs>
                  <SeriesFill id={look.pattern} pattern={look.fill} />
                </defs>
              )}
              {columns.map((at, column) => {
                const box = boxes[index]?.[column];
                const span = spans[index]?.[at];
                return box && span ? (
                  <rect
                    key={column}
                    className="nt-bar-chart-bar"
                    data-end={span.outer ? ENDS[orientation][span.end < 0 ? 1 : 0] : undefined}
                    fill={look.paint}
                    {...(look.fill === 'solid' || horizontal ? box : centreTile(box))}
                  />
                ) : null;
              })}
            </g>
          ) : null;
        })}
      </g>
      <ChartPoints
        grid={grid}
        positions={positions}
        state={state}
        plot={plot}
        width={layout.width}
        markers={[]}
        label={text.points}
        formatValue={layout.formatValue}
      />
    </CartesianFrame>
  );
}
