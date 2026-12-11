import { cx } from '@getnothing/ui';
import { scaleLinear } from 'd3-scale';
import { area, line } from 'd3-shape';
import type { ComponentProps } from 'react';

// A server component: no hooks, no state, no effects, no event handlers and no `'use client'` (ADR-022 §2). The SVG
// stretches to its box (`preserveAspectRatio="none"`) and its strokes do not (`vector-effect: non-scaling-stroke`),
// so it needs no measuring and no JavaScript in the browser.

export type SparklineVariant = 'line' | 'area';
/** The categorical series colour, `--nt-chart-1` to `--nt-chart-5` (ui's chart tokens, ADR-022 §3). */
export type SparklineSeries = 1 | 2 | 3 | 4 | 5;

export interface SparklineProps extends Omit<
  ComponentProps<'svg'>,
  'children' | 'role' | 'aria-label' | 'viewBox' | 'preserveAspectRatio'
> {
  /** The values, in order. `null` and non-finite values are gaps: the line breaks there and the summary skips them. */
  data: readonly (number | null)[];
  /** `line` draws the stroke only; `area` also fills under it, from the series colour at 10 % down to 0 %. */
  variant?: SparklineVariant | undefined;
  /** Marks the last value with a dot. A series with a single value always shows its dot. */
  dot?: boolean | undefined;
  /** Which chart colour token draws it: `--nt-chart-<series>`. */
  series?: SparklineSeries | undefined;
  /** What the values measure, e.g. "Revenue": it starts the generated accessible name. */
  title?: string | undefined;
  /** Replaces the generated accessible name. Use it to translate the summary or to say what matters in the trend. */
  label?: string | undefined;
  /**
   * Locale of the numbers in the generated name, as `Intl.NumberFormat` takes it: `'fr-FR'` writes 1 200 for 1,200. The
   * words stay English. Defaults to `'en-US'`, not the runtime's, so the server and the browser render the same name.
   */
  locale?: string | readonly string[] | undefined;
  /** Options of the numbers in the generated name, as `Intl.NumberFormat` takes them, e.g. `{ style: 'percent' }`. */
  formatOptions?: Intl.NumberFormatOptions | undefined;
}

/** The summary's words are English: its numbers are too, unless `locale` says otherwise. */
const DEFAULT_LOCALE = 'en-US';

/** The viewBox is a fixed square: the SVG stretches it to any box, so only the proportions of the data matter. */
const SIZE = 100;

interface Point {
  index: number;
  value: number;
}

const round = (value: number): number => Math.round(value * 1000) / 1000;
const isValue = (value: number | null): value is number => typeof value === 'number' && Number.isFinite(value);

/** The lowest and highest values, in one pass (no spread: a long series would overflow the call stack). */
function extent(points: Point[]): [number, number] {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const { value } of points) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return [min, max];
}

/** The generated accessible name: the count, then the first, last, minimum and maximum values (ADR-022 §4). */
function summarise(
  points: Point[],
  [min, max]: [number, number],
  title: string | undefined,
  locale: string | readonly string[] | undefined,
  formatOptions: Intl.NumberFormatOptions | undefined,
): string {
  const prefix = title ? `${title}: ` : '';
  const [head] = points;
  const tail = points.at(-1);
  if (!head || !tail) return title ? `${prefix}no data` : 'No data';
  const value = new Intl.NumberFormat(locale, formatOptions);
  if (points.length === 1) return `${prefix}1 value, ${value.format(head.value)}`;
  const count = new Intl.NumberFormat(locale).format(points.length);
  return (
    `${prefix}${count} values, first ${value.format(head.value)}, last ${value.format(tail.value)}, ` +
    `minimum ${value.format(min)}, maximum ${value.format(max)}`
  );
}

/** A word-sized trend with no axes, named by a summary of its values. Renders on the server. */
export function Sparkline({
  data,
  variant = 'line',
  dot = false,
  series = 1,
  title,
  label,
  locale = DEFAULT_LOCALE,
  formatOptions,
  className,
  ...props
}: SparklineProps) {
  const points: Point[] = [];
  data.forEach((value, index) => {
    if (isValue(value)) points.push({ index, value });
  });
  const domain = extent(points);

  // A degenerate domain (one index, or a flat series) maps to the middle of the range.
  const x = scaleLinear()
    .domain([0, Math.max(data.length - 1, 0)])
    .range([0, SIZE]);
  const y = scaleLinear().domain(domain).range([SIZE, 0]);
  const px = (_: number | null, index: number): number => x(index);
  // Only called for defined values.
  const py = (value: number | null): number => y(value ?? 0);

  const drawn = points.length > 1;
  const last = points.at(-1);

  return (
    <svg
      role="img"
      // An empty `label` would leave the image unnamed: it falls back to the summary.
      aria-label={label || summarise(points, domain, title, locale, formatOptions)}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      preserveAspectRatio="none"
      className={cx('nt-sparkline', className)}
      data-variant={variant}
      data-series={series}
      data-dot={dot || points.length === 1 ? '' : undefined}
      data-empty={points.length === 0 ? '' : undefined}
      {...props}
    >
      {drawn && variant === 'area' ? (
        <path
          className="nt-sparkline-area"
          d={area<number | null>().defined(isValue).x(px).y0(SIZE).y1(py).digits(3)(data) ?? undefined}
        />
      ) : null}
      {drawn ? (
        <path
          className="nt-sparkline-line"
          vectorEffect="non-scaling-stroke"
          d={line<number | null>().defined(isValue).x(px).y(py).digits(3)(data) ?? undefined}
        />
      ) : null}
      {last && (dot || !drawn) ? (
        // A zero-length segment with round caps and a non-scaling stroke: a circle in screen pixels, which a
        // `<circle>` in the stretched viewBox would not be.
        <path
          className="nt-sparkline-dot"
          vectorEffect="non-scaling-stroke"
          d={`M${round(x(last.index))},${round(y(last.value))}h0`}
        />
      ) : null}
    </svg>
  );
}
