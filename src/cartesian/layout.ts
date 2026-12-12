// The cartesian frame of Line, Area and Bar (ADR-022 §2): the x and y scales, the ticks that fit and the plot box, in
// px, for one width. Pure, so the server and the browser compute the same frame for the same width. The scales are
// d3-scale's; none of their types leaves this folder (ADR-022 §1).
import { scaleBand, scaleLinear, scaleUtc } from 'd3-scale';

import { TICK_FONT_SIZE, TICK_GAP, textWidth, thinTicks } from './ticks.ts';

/** What an x value may be: a `Date` makes a time scale, a number a linear one, a string a band scale. */
export type XValue = Date | number | string;
export type XScaleKind = 'time' | 'linear' | 'band';
export type Locale = string | readonly string[] | undefined;

export interface CartesianFormat {
  /** Options of the values (the y axis), as `Intl.NumberFormat` takes them. */
  value?: Intl.NumberFormatOptions | undefined;
  /** Options of the x values: `Intl.DateTimeFormat`'s for dates, `Intl.NumberFormat`'s for numbers. */
  x?: Intl.DateTimeFormatOptions | Intl.NumberFormatOptions | undefined;
}

export interface LayoutInput {
  /** The x value of each datum, in data order. */
  xValues: readonly unknown[];
  /** Every value the plot must show, across series; non-finite values are ignored. */
  yValues: readonly number[];
  width: number;
  height: number;
  locale?: Locale;
  format?: CartesianFormat | undefined;
}

export interface AxisTick {
  label: string;
  /** Centre of the label along its axis, in px: kept inside the frame at both ends of the x axis. */
  position: number;
}

/** What the frame draws: the plot box, the tick labels of both axes and the grid. */
export interface FrameLayout {
  width: number;
  height: number;
  /** The plot box, in px from the top left of the SVG. */
  plot: { left: number; top: number; right: number; bottom: number };
  /** The kind of x axis, when it is a scale of x values: the frame tells it with `data-x-scale`. */
  xKind?: XScaleKind | undefined;
  xTicks: AxisTick[];
  yTicks: AxisTick[];
  /**
   * The grid, when it is not one horizontal line per y tick: vertical lines (`axis: 'x'`) at these x positions, for a
   * value axis that runs across the plot (horizontal bars). End labels move to stay inside the SVG; lines do not.
   */
  grid?: { axis: 'x' | 'y'; lines: readonly number[] } | undefined;
}

export interface CartesianLayout extends FrameLayout {
  xKind: XScaleKind;
  /** The data indices in x order (data order on a band scale), without the ones whose x is not of the scale's kind. */
  order: number[];
  /** The x position of a datum's x value, or undefined when it is not of the scale's kind. */
  x: (value: unknown) => number | undefined;
  /** The y position of a value. */
  y: (value: number) => number;
  /** Spacing between neighbouring x positions, in px: what is left for a marker. */
  step: number;
  formatX: (value: XValue) => string;
  /**
   * Formats one x value in full, for a point's name, the tooltip and the data table: dates are sized to the spacing of
   * the data (a month and its year for monthly data), not to the tick step. `format.x` wins when given.
   */
  formatPoint: (value: unknown) => string;
  formatValue: (value: number) => string;
}

/** Space above the plot (the top tick label and markers), right of it (markers) and under it (the x labels). */
export const TOP = 8;
export const RIGHT = 8;
export const BOTTOM = TICK_GAP + Math.ceil(TICK_FONT_SIZE * 1.25);
/** Rough spacing the axes start from, in px, before ticks are dropped to fit. */
export const X_SPACING = 72;
export const Y_SPACING = 40;

export const DAY = 86_400_000;

export const isDate = (value: unknown): value is Date => value instanceof Date && !Number.isNaN(value.getTime());
export const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** The kind of the first usable x value decides the scale. */
export function xScaleKind(values: readonly unknown[]): XScaleKind {
  for (const value of values) {
    if (isDate(value)) return 'time';
    if (isNumber(value)) return 'linear';
    if (typeof value === 'string') return 'band';
  }
  return 'band';
}

/** The position of an x value on a time or linear scale, as a number, or undefined when it does not belong there. */
function numericKey(kind: XScaleKind, value: unknown): number | undefined {
  if (kind === 'time') return isDate(value) ? value.getTime() : undefined;
  return isNumber(value) ? value : undefined;
}

/** The category of an x value on a band scale: strings, and numbers as text. */
function bandKey(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  return isNumber(value) ? String(value) : undefined;
}

/** Date labels sized to the tick step. Times are UTC unless `timeZone` says otherwise: the server and the browser agree. */
export function dateOptions(step: number, years: number): Intl.DateTimeFormatOptions {
  if (step >= 360 * DAY) return { year: 'numeric' };
  if (step >= 28 * DAY) return years > 1 ? { month: 'short', year: 'numeric' } : { month: 'short' };
  if (step >= DAY) return { month: 'short', day: 'numeric' };
  if (step >= 3_600_000) return { hour: 'numeric' };
  return { hour: 'numeric', minute: '2-digit' };
}

/** Date options of one point, sized to the smallest spacing between the data's x values. */
export function pointDateOptions(spacing: number): Intl.DateTimeFormatOptions {
  if (spacing >= 360 * DAY) return { year: 'numeric' };
  if (spacing >= 28 * DAY) return { month: 'long', year: 'numeric' };
  if (spacing >= DAY) return { dateStyle: 'medium' };
  return { dateStyle: 'medium', timeStyle: 'short' };
}

function xFormatter(
  kind: XScaleKind,
  locale: Locale,
  options: CartesianFormat['x'],
  step: number,
  domain: [number, number],
): (value: unknown) => string {
  if (kind === 'time') {
    const years = new Date(domain[1]).getUTCFullYear() - new Date(domain[0]).getUTCFullYear() + 1;
    const format = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...(options ?? dateOptions(step, years)) });
    return (value) => (isDate(value) || isNumber(value) ? format.format(value) : String(value));
  }
  if (kind === 'linear') {
    // DateTimeFormat options have no meaning here: NumberFormat ignores the keys it does not know.
    const format = new Intl.NumberFormat(locale, options);
    return (value) => (isNumber(value) ? format.format(value) : String(value));
  }
  return (value) => (isDate(value) ? value.toISOString() : String(value));
}

/**
 * Whether a number's label states it exactly: the label must read as the value does at full precision, or a gridline
 * at 0.5 would be labelled "1" when the format rounds to units. Formats Intl refuses to widen are trusted as they are.
 */
export function exactNumber(
  locale: Locale,
  options: Intl.NumberFormatOptions | undefined,
): (value: number, label: string) => boolean {
  let precise: Intl.NumberFormat;
  try {
    // The minimum the format resolves to (a currency's 2 decimals, lowered by a smaller maximum) pads as it does.
    const resolved = new Intl.NumberFormat(locale, options).resolvedOptions();
    const significant =
      options?.minimumSignificantDigits !== undefined || options?.maximumSignificantDigits !== undefined;
    precise = new Intl.NumberFormat(locale, {
      ...options,
      roundingIncrement: undefined,
      roundingPriority: undefined,
      ...(significant
        ? {
            minimumSignificantDigits: resolved.minimumSignificantDigits,
            maximumSignificantDigits: 21,
            minimumFractionDigits: undefined,
            maximumFractionDigits: undefined,
          }
        : {
            minimumFractionDigits: resolved.minimumFractionDigits,
            maximumFractionDigits: Math.max(20, resolved.minimumFractionDigits ?? 0),
          }),
    });
  } catch {
    return () => true;
  }
  return (value, label) => precise.format(value) === label;
}

export const round = (value: number): number => Math.round(value * 100) / 100;

/** Keeps a label of this width inside [0, width], at a hundredth of a pixel. */
export const clamp = (centre: number, size: number, width: number): number =>
  round(Math.min(Math.max(centre, size / 2), Math.max(width - size / 2, size / 2)));

/**
 * Ticks of a continuous scale that fit: d3's nice ticks for fewer and fewer counts until none collide, then every k-th
 * of the last try. Each try formats its labels for its own step (months, then years…). A label that misstates its
 * value (`exact`) is dropped, and two neighbours that read the same collide: every label kept is true and differs
 * from its neighbours.
 */
export function fitTicks<Format extends (value: number) => string>(
  ticksFor: (count: number) => number[],
  start: number,
  formatFor: (ticks: number[]) => Format,
  measure: (value: number, label: string) => AxisTick & { size: number },
  exact: (value: number, label: string) => boolean = () => true,
): { ticks: AxisTick[]; values: number[]; format: Format } {
  for (let count = Math.max(start, 2); ; count--) {
    const values = ticksFor(count);
    const format = formatFor(values);
    const ticks = values.map((value) => ({ ...measure(value, format(value)), value }));
    const kept = thinTicks(ticks.filter((tick) => exact(tick.value, tick.label)));
    if (kept.length === ticks.length || count <= 2)
      return {
        ticks: kept.map(({ label, position }) => ({ label, position })),
        values: kept.map((tick) => tick.value),
        format,
      };
  }
}

export function layoutCartesian({ xValues, yValues, width, height, locale, format }: LayoutInput): CartesianLayout {
  const formatValue = (
    (number) => (value: number) =>
      number.format(value)
  )(new Intl.NumberFormat(locale, format?.value));

  // y first: its labels set the left margin, which sets the plot width the x ticks depend on.
  let low = 0;
  let high = 0;
  for (const value of yValues) {
    if (!isNumber(value)) continue;
    if (value < low) low = value;
    if (value > high) high = value;
  }
  if (low === high) high = 1;
  const top = TOP;
  const bottom = Math.max(height - BOTTOM, top + 1);
  const yCount = Math.max(2, Math.floor((bottom - top) / Y_SPACING));
  const yScale = scaleLinear().domain([low, high]).nice(yCount).range([bottom, top]);
  const { ticks: yTicks } = fitTicks(
    (count) => yScale.ticks(count),
    yCount,
    () => formatValue,
    (value, label) => ({ label, position: round(yScale(value)), size: TICK_FONT_SIZE }),
    exactNumber(locale, format?.value),
  );
  const left = Math.ceil(Math.max(0, ...yTicks.map((tick) => textWidth(tick.label))) + TICK_GAP);
  const right = Math.max(width - RIGHT, left + 1);

  const xKind = xScaleKind(xValues);
  let order: number[];
  let x: (value: unknown) => number | undefined;
  let xTicks: AxisTick[];
  let step: number;
  let formatX: (value: unknown) => string;
  let formatPoint: (value: unknown) => string;

  if (xKind === 'band') {
    const categories = xValues.map(bandKey);
    order = categories.flatMap((key, index) => (key === undefined ? [] : [index]));
    const domain = [...new Set(categories.filter((key) => key !== undefined))];
    const band = scaleBand<string>().domain(domain).range([left, right]);
    const half = band.bandwidth() / 2;
    const centre = (key: string | undefined): number | undefined => {
      const start = key === undefined ? undefined : band(key);
      return start === undefined ? undefined : start + half;
    };
    step = band.step();
    x = (value) => centre(bandKey(value));
    formatX = xFormatter(xKind, locale, format?.x, 0, [0, 0]);
    formatPoint = formatX;
    xTicks = thinTicks(
      domain.map((key) => {
        const label = formatX(key);
        const size = textWidth(label);
        return { label, size, position: clamp(centre(key) ?? left, size, width) };
      }),
    ).map(({ label, position }) => ({ label, position }));
  } else {
    const keyed = xValues.flatMap((value, index) => {
      const key = numericKey(xKind, value);
      return key === undefined ? [] : [{ index, key }];
    });
    keyed.sort((a, b) => a.key - b.key);
    order = keyed.map(({ index }) => index);
    // Sorted: the ends are the extent.
    let min = keyed[0]?.key ?? 0;
    let max = keyed.at(-1)?.key ?? 1;
    // One x value: widen the domain so the point sits in the middle.
    if (min === max) [min, max] = xKind === 'time' ? [min - DAY, max + DAY] : [min - 1, max + 1];
    let position: (key: number) => number;
    let ticksFor: (count: number) => number[];
    if (xKind === 'time') {
      const scale = scaleUtc().domain([min, max]).range([left, right]);
      position = (key) => scale(key);
      ticksFor = (count) => scale.ticks(count).map(Number);
    } else {
      const scale = scaleLinear().domain([min, max]).range([left, right]);
      position = (key) => scale(key);
      ticksFor = (count) => scale.ticks(count);
    }
    const distinct = new Set(keyed.map(({ key }) => key)).size;
    step = distinct > 1 ? (right - left) / (distinct - 1) : right - left;
    x = (value) => {
      const key = numericKey(xKind, value);
      return key === undefined ? undefined : position(key);
    };
    const start = Math.max(2, Math.floor((right - left) / X_SPACING));
    const domain: [number, number] = [min, max];
    const fitted = fitTicks(
      ticksFor,
      start,
      ([first, second]) =>
        xFormatter(
          xKind,
          locale,
          format?.x,
          first !== undefined && second !== undefined ? second - first : max - min,
          domain,
        ),
      (key, label) => {
        const size = textWidth(label);
        return { label, size, position: clamp(position(key), size, width) };
      },
      // A date label names the period its tick falls in: true. A number must read as its value.
      xKind === 'linear' ? exactNumber(locale, format?.x) : undefined,
    );
    xTicks = fitted.ticks;
    formatX = fitted.format;
    if (xKind === 'time' && !format?.x) {
      let spacing = Infinity;
      for (let at = 1; at < keyed.length; at++) {
        const gap = (keyed[at]?.key ?? 0) - (keyed[at - 1]?.key ?? 0);
        if (gap > 0 && gap < spacing) spacing = gap;
      }
      const point = new Intl.DateTimeFormat(locale, {
        timeZone: 'UTC',
        ...pointDateOptions(Number.isFinite(spacing) ? spacing : DAY),
      });
      formatPoint = (value) => (isDate(value) || isNumber(value) ? point.format(value) : String(value));
    } else formatPoint = formatX;
  }

  return {
    width,
    height,
    plot: { left, top, right, bottom },
    xKind,
    order,
    x,
    y: (value) => yScale(value),
    step,
    xTicks,
    yTicks,
    formatX,
    formatPoint,
    formatValue,
  };
}
