'use client';

import { cx } from '@getnothing/ui';
import { area, curveLinear, curveMonotoneX, curveStep, stack } from 'd3-shape';
import { useId } from 'react';
import type { ComponentProps } from 'react';

import { ChartDataTable } from '../../cartesian/data-table.tsx';
import { SeriesFill } from '../../cartesian/fill-pattern.tsx';
import { CartesianFrame } from '../../cartesian/frame.tsx';
import { useHiddenSeries } from '../../cartesian/hidden-series.ts';
import { ChartPoints, usePointState } from '../../cartesian/interaction.tsx';
import type { PointPositions } from '../../cartesian/interaction.tsx';
import { layoutCartesian } from '../../cartesian/layout.ts';
import { ChartLegend } from '../../cartesian/legend.tsx';
import { fillPattern, patternsOn } from '../../cartesian/patterns.ts';
import { summarize } from '../../cartesian/points.ts';
import type { PointGrid } from '../../cartesian/points.ts';
import { ChartTooltip } from '../../cartesian/tooltip.tsx';
import { DEFAULT_WIDTH, useWidth } from '../../cartesian/use-width.ts';

// A client component, like LineChart: it measures its container with ResizeObserver after hydration (ADR-022 §2).

/** The keys of `Datum` whose values are of type `Value`. */
type KeysOf<Datum, Value> = Extract<
  { [Key in keyof Datum]-?: Datum[Key] extends Value ? Key : never }[keyof Datum],
  string
>;

/** The categorical colour token of a series, `--nt-chart-1` to `--nt-chart-5` (ui's chart tokens, ADR-022 §3). */
export type AreaChartColor = 1 | 2 | 3 | 4 | 5;
/** How the edge of an area joins the points: straight segments, a smooth curve that never overshoots, or steps. */
export type AreaChartCurve = 'linear' | 'monotone' | 'step';

export interface AreaChartSeries<Datum> {
  /** The field of each datum that holds this series' value: a number, or `null` for a gap. */
  key: KeysOf<Datum, number | null | undefined>;
  /** The series' name, for people. */
  label: string;
  /** The colour token that draws it; by default the series' position, from 1, starting over after 5. */
  color?: AreaChartColor | undefined;
}

/**
 * When series get a fill pattern of their own (solid, diagonal hatch, dots, cross-hatch, vertical lines): with more
 * than one series (`auto`), always, or never. Colour is then never the only cue (WCAG 1.4.1).
 */
export type AreaChartPatterns = 'auto' | 'always' | 'never';

/** The chart's own words, for people: translate them with the rest of the interface. */
export interface AreaChartLabels {
  /** Names the legend's list of series. Defaults to `'Legend'`. */
  legend?: string | undefined;
  /** Says why the last visible series cannot be turned off. Defaults to `'At least one series stays visible.'`. */
  lastVisible?: string | undefined;
  /** Names the group of data points. Defaults to `'Data points'`. */
  points?: string | undefined;
  /** The data table's disclosure button. Defaults to `'Show data'`. */
  showData?: string | undefined;
  /** Header of the data table's x column. Defaults to the name of the `x` field. */
  x?: string | undefined;
}

export interface AreaChartFormat {
  /** Options of the values, as `Intl.NumberFormat` takes them, e.g. `{ style: 'currency', currency: 'EUR' }`. */
  value?: Intl.NumberFormatOptions | undefined;
  /** Options of the x values: `Intl.DateTimeFormat`'s for dates (UTC unless `timeZone` says), `Intl.NumberFormat`'s for numbers. */
  x?: Intl.DateTimeFormatOptions | Intl.NumberFormatOptions | undefined;
}

export interface AreaChartProps<Datum extends object> extends Omit<
  ComponentProps<'figure'>,
  'children' | 'title' | 'role' | 'aria-labelledby' | 'aria-describedby'
> {
  /** One object per x value. */
  data: readonly Datum[];
  /** The field that holds the x value: `Date`s make a time axis, numbers a linear one, strings categories. */
  x: KeysOf<Datum, Date | number | string>;
  /** The areas, in order: stacked, the first is at the bottom. Each gets its colour and fill from its position. */
  series: readonly AreaChartSeries<Datum>[];
  /** Names the chart: shown above it and its accessible name. */
  title: string;
  /** Says what the chart shows or what to see in it: shown under the title and its accessible description. */
  description?: string | undefined;
  /**
   * Locale of the numbers and dates, as `Intl` takes it. Defaults to `'en-US'`, not the runtime's, so the server and
   * the browser render the same labels.
   */
  locale?: string | readonly string[] | undefined;
  /** `Intl` options of the values and of the x values. */
  format?: AreaChartFormat | undefined;
  /** Height of the plot with its x labels, in px. */
  height?: number | undefined;
  /** How the edge of each area joins the points. */
  curve?: AreaChartCurve | undefined;
  /**
   * Stacks the series, each on top of the ones before it, so the top edge reads as their total. The values should all
   * be positive, or all negative. A gap counts as zero for the series above it.
   */
  stacked?: boolean | undefined;
  /** When series get their own fill pattern. */
  patterns?: AreaChartPatterns | undefined;
  /** The chart's own words: the legend, the points and the data table. */
  labels?: AreaChartLabels | undefined;
}

/** A fixed default, like Sparkline's: the runtime's locale may differ between the server and the browser. */
const DEFAULT_LOCALE = 'en-US';

const DEFAULT_LABELS = {
  legend: 'Legend',
  lastVisible: 'At least one series stays visible.',
  points: 'Data points',
  showData: 'Show data',
} as const;

const CURVES = { linear: curveLinear, monotone: curveMonotoneX, step: curveStep } as const;

/** One x value of an area, in px: its position, its edge and its base. */
interface Band {
  x: number;
  top: number;
  base: number;
}

const isValue = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/**
 * One or more areas over a shared x axis, on the cartesian frame, side by side or stacked, with the interaction layer of
 * ADR-022 §4: a legend that toggles series, keyboard data points, a tooltip on hover and focus, and a "Show data"
 * table. Each area fades from its colour at 10 % at the top to nothing at the bottom (ADR-022 §5), under a line.
 */
export function AreaChart<Datum extends object>({
  data,
  x,
  series,
  title,
  description,
  locale = DEFAULT_LOCALE,
  format,
  height = 240,
  curve = 'monotone',
  stacked = false,
  patterns = 'auto',
  labels,
  className,
  ...props
}: AreaChartProps<Datum>) {
  const id = useId();
  const [measured, plotRef] = useWidth();
  const { isHidden, toggle } = useHiddenSeries(series.map((entry) => entry.key));
  const value = (datum: Datum, key: PropertyKey): unknown => Reflect.get(datum, key);
  const own = (datum: Datum | undefined, index: number): number | null => {
    const key = series[index]?.key;
    const number = datum === undefined || key === undefined ? undefined : value(datum, key);
    return isValue(number) ? number : null;
  };
  const text = { ...DEFAULT_LABELS, ...labels };

  // Where each area sits, by series and datum (in data order): its base and its edge, in values. Stacked, a series
  // sits on the ones before it, hidden ones included, so toggling one moves nothing; a gap counts as zero there.
  const layers = stacked
    ? stack<Datum, number>()
        .keys(series.map((_, index) => index))
        .value((datum, index) => own(datum, index) ?? 0)(data)
        .map((layer) => layer.map(([base, top]) => ({ base, top })))
    : series.map((_, index) => data.map((datum) => ({ base: 0, top: own(datum, index) ?? 0 })));
  const extent = (index: number, at: number) => (own(data[at], index) === null ? undefined : layers[index]?.[at]);

  const yValues: number[] = [];
  series.forEach((_, index) => {
    data.forEach((__, at) => {
      const band = extent(index, at);
      if (band) yValues.push(band.base, band.top);
    });
  });
  const layout = layoutCartesian({
    xValues: data.map((datum) => value(datum, x)),
    yValues,
    width: measured ?? DEFAULT_WIDTH,
    height,
    locale,
    format,
  });

  const shape = area<Band | null>()
    .defined((band) => band !== null)
    .x((band) => band?.x ?? 0)
    .y0((band) => band?.base ?? 0)
    .y1((band) => band?.top ?? 0)
    .curve(CURVES[curve])
    .digits(2);
  const edge = shape.lineY1().digits(2);
  const patterned = patternsOn(patterns, series.length);
  const looks = series.map((entry, index) => ({
    fill: patterned ? fillPattern(index) : ('solid' as const),
    color: entry.color ?? (index % 5) + 1,
    gradient: `${id}-gradient-${index}`,
    pattern: `${id}-fill-${index}`,
  }));

  // The interaction layer sees columns: the data in x order. Names, the tooltip and the table give each series' own
  // value; the points sit on the edge of its area, which is the running total when stacked.
  const columns = layout.order;
  const grid: PointGrid = {
    columns: columns.map((at) => {
      const datum = data[at];
      return datum === undefined ? '' : layout.formatPoint(value(datum, x));
    }),
    series: series.map((entry, index) => ({
      label: entry.label,
      color: looks[index]?.color ?? 1,
      hidden: isHidden(entry.key),
      values: columns.map((at) => own(data[at], index)),
    })),
    stacked,
  };
  const xs = columns.map((at) => {
    const datum = data[at];
    return (datum === undefined ? undefined : layout.x(value(datum, x))) ?? 0;
  });
  const positions: PointPositions = {
    columns: xs,
    point: ({ series: index, column }) => {
      const band = extent(index, columns[column] ?? -1);
      return band ? { x: xs[column] ?? 0, y: layout.y(band.top) } : null;
    },
  };
  const state = usePointState(grid, positions, layout.width);

  // A sample of the area: a tint of its colour with its fill pattern, under its edge.
  const swatch = (index: number) => {
    const look = looks[index];
    return look ? (
      <svg className="nt-chart-swatch" width="20" height="10" viewBox="0 0 20 10" aria-hidden="true" focusable="false">
        <g className="nt-chart-series" data-series={look.color} data-fill={look.fill}>
          <rect className="nt-area-chart-fill" x="1" y="1.5" width="18" height="8" />
          {look.fill === 'solid' ? null : (
            <rect
              className="nt-area-chart-pattern"
              x="1"
              y="1.5"
              width="18"
              height="8"
              fill={`url(#${look.pattern})`}
            />
          )}
          <path className="nt-chart-line" d="M1,1.5H19" />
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

  return (
    <CartesianFrame
      title={title}
      description={description}
      layout={layout}
      plotRef={plotRef}
      className={cx('nt-area-chart', className)}
      data-curve={curve}
      data-stacked={stacked ? '' : undefined}
      data-measured={measured === undefined ? undefined : ''}
      data-empty={yValues.length === 0 ? '' : undefined}
      data-patterns={patterned ? '' : undefined}
      legend={legend}
      overlay={tooltip}
      footer={table}
      {...props}
    >
      <g className="nt-chart-marks" aria-hidden="true">
        {series.map((entry, index) => {
          const { fill, color, gradient, pattern } = looks[index] ?? {
            fill: 'solid' as const,
            color: 1,
            gradient: '',
            pattern: '',
          };
          const bands = columns.map((at): Band | null => {
            const datum = data[at];
            const position = datum === undefined ? undefined : layout.x(value(datum, x));
            const band = extent(index, at);
            return position !== undefined && band
              ? { x: position, top: layout.y(band.top), base: layout.y(band.base) }
              : null;
          });
          const d = shape(bands) ?? undefined;
          return (
            <g
              key={`${entry.key}-${index}`}
              className="nt-chart-series"
              data-series={color}
              data-fill={fill}
              data-hidden={grid.series[index]?.hidden ? '' : undefined}
            >
              {/* Declared in the series' group: `currentColor` in them is the series colour (ADR-003). */}
              <defs>
                <linearGradient id={gradient} className="nt-area-chart-gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop className="nt-area-chart-stop" data-stop="start" offset="0" />
                  <stop className="nt-area-chart-stop" data-stop="end" offset="1" />
                </linearGradient>
                {fill === 'solid' ? null : <SeriesFill id={pattern} pattern={fill} />}
              </defs>
              <path className="nt-area-chart-fill" d={d} fill={`url(#${gradient})`} />
              {fill === 'solid' ? null : <path className="nt-area-chart-pattern" d={d} fill={`url(#${pattern})`} />}
              <path className="nt-chart-line" d={edge(bands) ?? undefined} />
            </g>
          );
        })}
      </g>
      <ChartPoints
        grid={grid}
        positions={positions}
        state={state}
        plot={layout.plot}
        width={layout.width}
        markers={series.map(() => 'circle' as const)}
        label={text.points}
        formatValue={layout.formatValue}
      />
    </CartesianFrame>
  );
}
