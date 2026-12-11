'use client';

import { cx } from '@getnothing/ui';
import { curveLinear, curveMonotoneX, curveStep, line } from 'd3-shape';
import type { ComponentProps } from 'react';

import { CartesianFrame } from '../../cartesian/frame.tsx';
import { layoutCartesian } from '../../cartesian/layout.ts';
import { MARKER_RADIUS, markerPath, seriesPattern } from '../../cartesian/patterns.ts';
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
}

/** A fixed default, like Sparkline's: the runtime's locale may differ between the server and the browser. */
const DEFAULT_LOCALE = 'en-US';

const CURVES = { linear: curveLinear, monotone: curveMonotoneX, step: curveStep } as const;

/** Markers show at every point while points are at least this far apart, in px; isolated points always show theirs. */
const MARKER_SPACING = MARKER_RADIUS * 2 + 9;

interface Point {
  x: number;
  y: number;
}

const isValue = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** One or more lines over a shared x axis, on the cartesian frame. Static: the interaction layer comes with UIL-182. */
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
  className,
  ...props
}: LineChartProps<Datum>) {
  const [measured, plotRef] = useWidth();
  const value = (datum: Datum, key: PropertyKey): unknown => Reflect.get(datum, key);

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
      {...props}
    >
      <g className="nt-chart-marks">
        {series.map((entry, index) => {
          const { pattern, marker } = seriesPattern(index);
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
              data-series={entry.color ?? (index % 5) + 1}
              data-pattern={pattern}
              data-marker={marker}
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
    </CartesianFrame>
  );
}
