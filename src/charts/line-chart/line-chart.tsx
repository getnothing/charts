'use client';

import { cx } from '@getnothing/ui';
import { curveLinear, curveMonotoneX, curveStep, line } from 'd3-shape';
import { useState } from 'react';
import type { ComponentProps } from 'react';

import { ChartDataTable } from '../../cartesian/data-table.tsx';
import { CartesianFrame } from '../../cartesian/frame.tsx';
import { ChartPoints, usePointState } from '../../cartesian/interaction.tsx';
import type { PointPositions } from '../../cartesian/interaction.tsx';
import { layoutCartesian } from '../../cartesian/layout.ts';
import { ChartLegend } from '../../cartesian/legend.tsx';
import { MARKER_RADIUS, markerPath, patternsOn, seriesPattern } from '../../cartesian/patterns.ts';
import { summarize } from '../../cartesian/points.ts';
import type { PointGrid } from '../../cartesian/points.ts';
import { ChartTooltip } from '../../cartesian/tooltip.tsx';
import { DEFAULT_WIDTH, useWidth } from '../../cartesian/use-width.ts';

// A client component: it measures its container with ResizeObserver after hydration (ADR-022 §2). The server and the
// hydrating render draw the same frame at DEFAULT_WIDTH; the first measure lays it out again for the real width.

/** The keys of `Datum` whose values are of type `Value`. */
type KeysOf<Datum, Value> = Extract<
  { [Key in keyof Datum]-?: Datum[Key] extends Value ? Key : never }[keyof Datum],
  string
>;

/** The categorical colour token of a series, `--nt-chart-1` to `--nt-chart-5` (ui's chart tokens, ADR-022 §3). */
export type LineChartColor = 1 | 2 | 3 | 4 | 5;
/** How the line joins the points: straight segments, a smooth curve that never overshoots a value, or steps. */
export type LineChartCurve = 'linear' | 'monotone' | 'step';

export interface LineChartSeries<Datum> {
  /** The field of each datum that holds this series' value: a number, or `null` for a gap. */
  key: KeysOf<Datum, number | null | undefined>;
  /** The series' name, for people. */
  label: string;
  /** The colour token that draws it; by default the series' position, from 1, starting over after 5. */
  color?: LineChartColor | undefined;
}

/**
 * When series get a dash array and a marker shape of their own: with more than one series (`auto`), always, or never
 * (solid lines with circle markers). Colour is then never the only cue (WCAG 1.4.1).
 */
export type LineChartPatterns = 'auto' | 'always' | 'never';

/** The chart's own words, for people: translate them with the rest of the interface. */
export interface LineChartLabels {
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

export interface LineChartFormat {
  /** Options of the values, as `Intl.NumberFormat` takes them, e.g. `{ style: 'currency', currency: 'EUR' }`. */
  value?: Intl.NumberFormatOptions | undefined;
  /** Options of the x values: `Intl.DateTimeFormat`'s for dates (UTC unless `timeZone` says), `Intl.NumberFormat`'s for numbers. */
  x?: Intl.DateTimeFormatOptions | Intl.NumberFormatOptions | undefined;
}

export interface LineChartProps<Datum extends object> extends Omit<
  ComponentProps<'figure'>,
  'children' | 'title' | 'role' | 'aria-labelledby' | 'aria-describedby'
> {
  /** One object per x value. */
  data: readonly Datum[];
  /** The field that holds the x value: `Date`s make a time axis, numbers a linear one, strings categories. */
  x: KeysOf<Datum, Date | number | string>;
  /** The lines, in order. Each gets its colour, dash array and marker shape from its position. */
  series: readonly LineChartSeries<Datum>[];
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
  format?: LineChartFormat | undefined;
  /** Height of the plot with its x labels, in px. */
  height?: number | undefined;
  /** How the line joins the points. */
  curve?: LineChartCurve | undefined;
  /** When series get their own dash array and marker shape. */
  patterns?: LineChartPatterns | undefined;
  /** The chart's own words: the legend, the points and the data table. */
  labels?: LineChartLabels | undefined;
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

/** Markers show at every point while points are at least this far apart, in px; isolated points always show theirs. */
const MARKER_SPACING = MARKER_RADIUS * 2 + 9;

interface Point {
  x: number;
  y: number;
}

const isValue = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/**
 * One or more lines over a shared x axis, on the cartesian frame, with the interaction layer of ADR-022 §4: a legend
 * that toggles series, keyboard data points, a tooltip on hover and focus, and a "Show data" table.
 */
export function LineChart<Datum extends object>({
  data,
  x,
  series,
  title,
  description,
  locale = DEFAULT_LOCALE,
  format,
  height = 240,
  curve = 'monotone',
  patterns = 'auto',
  labels,
  className,
  ...props
}: LineChartProps<Datum>) {
  const [measured, plotRef] = useWidth();
  // Toggled off in the legend, by key: a series keeps its state when the series list changes around it.
  const [hiddenKeys, setHiddenKeys] = useState<ReadonlySet<string>>(() => new Set());
  const value = (datum: Datum, key: PropertyKey): unknown => Reflect.get(datum, key);
  const text = { ...DEFAULT_LABELS, ...labels };

  const yValues: number[] = [];
  for (const datum of data) {
    for (const { key } of series) {
      const number = value(datum, key);
      if (isValue(number)) yValues.push(number);
    }
  }
  const layout = layoutCartesian({
    xValues: data.map((datum) => value(datum, x)),
    yValues,
    width: measured ?? DEFAULT_WIDTH,
    height,
    locale,
    format,
  });

  const path = line<Point | null>()
    .defined((point) => point !== null)
    .x((point) => point?.x ?? 0)
    .y((point) => point?.y ?? 0)
    .curve(CURVES[curve])
    .digits(2);
  const showMarkers = layout.step >= MARKER_SPACING;
  const patterned = patternsOn(patterns, series.length);
  const looks = series.map((entry, index) => ({
    ...seriesPattern(index, patterned),
    color: entry.color ?? (index % 5) + 1,
  }));

  // The interaction layer sees columns: the data in x order.
  const columns = layout.order;
  const isHidden = (key: string): boolean => hiddenKeys.has(key) && series.some((entry) => !hiddenKeys.has(entry.key));
  const grid: PointGrid = {
    columns: columns.map((at) => {
      const datum = data[at];
      return datum === undefined ? '' : layout.formatPoint(value(datum, x));
    }),
    series: series.map((entry, index) => ({
      label: entry.label,
      color: looks[index]?.color ?? 1,
      hidden: isHidden(entry.key),
      values: columns.map((at) => {
        const datum = data[at];
        const number = datum === undefined ? undefined : value(datum, entry.key);
        return isValue(number) ? number : null;
      }),
    })),
  };
  const positions: PointPositions = {
    x: columns.map((at) => {
      const datum = data[at];
      return (datum === undefined ? undefined : layout.x(value(datum, x))) ?? 0;
    }),
    y: ({ series: index, column }) => {
      const number = grid.series[index]?.values[column];
      return typeof number === 'number' ? layout.y(number) : null;
    },
  };
  const state = usePointState(grid, positions, layout.width);

  const swatch = (index: number) => {
    const look = looks[index];
    return look ? (
      <svg className="nt-chart-swatch" width="20" height="10" viewBox="0 0 20 10" aria-hidden="true" focusable="false">
        <g className="nt-chart-series" data-series={look.color} data-pattern={look.pattern} data-marker={look.marker}>
          <path className="nt-chart-line" d="M2,5H18" />
          <path className="nt-chart-marker" d={markerPath(look.marker, 10, 5)} />
        </g>
      </svg>
    ) : null;
  };

  const toggle = (index: number) => {
    const key = series[index]?.key;
    if (key === undefined) return;
    setHiddenKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else if (series.some((entry) => entry.key !== key && !next.has(entry.key))) next.add(key);
      return next;
    });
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
      className={cx('nt-line-chart', className)}
      data-curve={curve}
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
          const { pattern, marker, color } = looks[index] ?? { ...seriesPattern(index, patterned), color: 1 };
          const points = layout.order.map((at): Point | null => {
            const datum = data[at];
            if (datum === undefined) return null;
            const position = layout.x(value(datum, x));
            const number = value(datum, entry.key);
            return position !== undefined && isValue(number) ? { x: position, y: layout.y(number) } : null;
          });
          // A point with no neighbour draws no segment: its marker is all that shows it.
          const markers = points.filter(
            (point, at): point is Point => point !== null && (showMarkers || (!points[at - 1] && !points[at + 1])),
          );
          return (
            <g
              key={`${entry.key}-${index}`}
              className="nt-chart-series"
              data-series={color}
              data-pattern={pattern}
              data-marker={marker}
              data-hidden={grid.series[index]?.hidden ? '' : undefined}
            >
              <path className="nt-chart-line" d={path(points) ?? undefined} />
              {markers.length > 0 ? (
                <path
                  className="nt-chart-marker"
                  d={markers.map((point) => markerPath(marker, point.x, point.y)).join('')}
                />
              ) : null}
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
        markers={looks.map((look) => look.marker)}
        label={text.points}
        formatValue={layout.formatValue}
      />
    </CartesianFrame>
  );
}
