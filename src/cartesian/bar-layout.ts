// The frame of a bar chart (ADR-022 §5 and §6): a band scale of categories and a linear scale of values that always
// holds zero, laid out vertically (categories along x) or horizontally (categories down y). Pure, like the cartesian
// layout, so the server and the browser compute the same frame for the same width; d3 types stay in this folder.
import { scaleBand, scaleLinear } from 'd3-scale';

import {
  BOTTOM,
  DAY,
  RIGHT,
  TOP,
  X_SPACING,
  Y_SPACING,
  clamp,
  dateOptions,
  exactNumber,
  fitTicks,
  isDate,
  isNumber,
  pointDateOptions,
  round,
  xScaleKind,
} from './layout.ts';
import type { AxisTick, CartesianFormat, FrameLayout, Locale } from './layout.ts';
import type { Box } from './points.ts';
import { TICK_FONT_SIZE, TICK_GAP, textWidth, thinTicks } from './ticks.ts';

export type BarOrientation = 'vertical' | 'horizontal';

export interface BarLayoutInput {
  /** The category of each datum, in data order: strings, numbers or dates, all of the first one's kind. */
  categories: readonly unknown[];
  /** Every value the plot must reach, bases and ends of bars alike; non-finite values are ignored. */
  values: readonly number[];
  width: number;
  height: number;
  orientation?: BarOrientation | undefined;
  locale?: Locale;
  format?: CartesianFormat | undefined;
}

export interface BarLayout extends FrameLayout {
  orientation: BarOrientation;
  /** The data indices with a category, in data order: one column each. */
  order: number[];
  /** Where a category's band starts along the category axis, in px, or undefined when it has none. */
  band: (category: unknown) => number | undefined;
  /** The thickness of a band, in px: what the bars of one category share. */
  bandwidth: number;
  /** From the start of one band to the next, in px: a band and the room around it. */
  step: number;
  /** The position of a value along the value axis, in px. */
  value: (value: number) => number;
  /** Formats a category in full, for a point's name, the tooltip and the data table. */
  formatPoint: (category: unknown) => string;
  formatValue: (value: number) => string;
}

/** Room between bands, then at both ends, as fractions of a band's step. */
const PADDING_INNER = 0.2;
const PADDING_OUTER = 0.1;
/** Category labels left of horizontal bars take at most this share of the width; longer ones are shortened. */
const LABEL_SHARE = 0.4;
const ELLIPSIS = '…';
/** The page between neighbouring bars, in a group or in a stack, in px: fills never touch. */
export const BAR_GAP = 2;

/** The text of a category label, shortened with an ellipsis until its estimated width fits. */
function shorten(label: string, width: number): string {
  if (textWidth(label) <= width) return label;
  const chars = [...label];
  while (chars.length > 0 && textWidth(chars.join('') + ELLIPSIS) > width) chars.pop();
  return chars.join('').trimEnd() + ELLIPSIS;
}

/**
 * The categories of the data: a key per datum (equal categories share a band), and how to write one, short for a
 * tick and in full for a name. Dates are UTC, sized to the smallest spacing between them: "Mar" ticks, "March 2026"
 * names for monthly data. Numbers use `format.x` as `Intl.NumberFormat` options.
 */
function categoryFormat(
  categories: readonly unknown[],
  locale: Locale,
  options: CartesianFormat['x'],
): {
  key: (value: unknown) => string | undefined;
  tick: (value: unknown) => string;
  point: (value: unknown) => string;
} {
  const kind = xScaleKind(categories);
  if (kind === 'time') {
    const times = [...new Set(categories.filter(isDate).map((date) => date.getTime()))].sort((a, b) => a - b);
    let spacing = Infinity;
    for (let at = 1; at < times.length; at++) spacing = Math.min(spacing, (times[at] ?? 0) - (times[at - 1] ?? 0));
    if (!Number.isFinite(spacing)) spacing = DAY;
    const years = new Date(times.at(-1) ?? 0).getUTCFullYear() - new Date(times[0] ?? 0).getUTCFullYear() + 1;
    const tick = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...(options ?? dateOptions(spacing, years)) });
    const point = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...(options ?? pointDateOptions(spacing)) });
    return {
      key: (value) => (isDate(value) ? String(value.getTime()) : undefined),
      tick: (value) => (isDate(value) ? tick.format(value) : String(value)),
      point: (value) => (isDate(value) ? point.format(value) : String(value)),
    };
  }
  if (kind === 'linear') {
    // DateTimeFormat options have no meaning here: NumberFormat ignores the keys it does not know.
    const number = new Intl.NumberFormat(locale, options);
    const write = (value: unknown) => (isNumber(value) ? number.format(value) : String(value));
    return { key: (value) => (isNumber(value) ? String(value) : undefined), tick: write, point: write };
  }
  const key = (value: unknown) => (typeof value === 'string' || isNumber(value) ? String(value) : undefined);
  const write = (value: unknown) => key(value) ?? String(value);
  return { key, tick: write, point: write };
}

/**
 * Lays out a bar chart for one width. The value axis is nice and always holds zero, the baseline bars grow from; its
 * labels are true to their value and never collide, as on the cartesian frame. Categories keep data order, the first
 * at the left or at the top, and their labels drop out by stride before they collide (8px). Left of horizontal bars,
 * a label longer than 40 % of the width is shortened: the full one is in the points' names and the table.
 */
export function layoutBars({
  categories,
  values,
  width,
  height,
  orientation = 'vertical',
  locale,
  format,
}: BarLayoutInput): BarLayout {
  const formatValue = (
    (number) => (value: number) =>
      number.format(value)
  )(new Intl.NumberFormat(locale, format?.value));
  const exact = exactNumber(locale, format?.value);
  const category = categoryFormat(categories, locale, format?.x);
  const keys = categories.map(category.key);
  const order = keys.flatMap((key, index) => (key === undefined ? [] : [index]));
  const domain = [...new Set(keys.filter((key) => key !== undefined))];
  // The first datum of each category names its band.
  const firstOf = new Map<string, unknown>();
  keys.forEach((key, index) => {
    if (key !== undefined && !firstOf.has(key)) firstOf.set(key, categories[index]);
  });

  let low = 0;
  let high = 0;
  for (const value of values) {
    if (!isNumber(value)) continue;
    if (value < low) low = value;
    if (value > high) high = value;
  }
  if (low === high) high = 1;

  const top = TOP;
  const bottom = Math.max(height - BOTTOM, top + 1);
  const bands = scaleBand<string>().domain(domain).paddingInner(PADDING_INNER).paddingOuter(PADDING_OUTER);
  let left: number;
  let right: number;
  let xTicks: AxisTick[];
  let yTicks: AxisTick[];
  let value: (value: number) => number;
  let grid: FrameLayout['grid'];

  if (orientation === 'vertical') {
    const count = Math.max(2, Math.floor((bottom - top) / Y_SPACING));
    const scale = scaleLinear().domain([low, high]).nice(count).range([bottom, top]);
    yTicks = fitTicks(
      (ticks) => scale.ticks(ticks),
      count,
      () => formatValue,
      (tick, label) => ({ label, position: round(scale(tick)), size: TICK_FONT_SIZE }),
      exact,
    ).ticks;
    left = Math.ceil(Math.max(0, ...yTicks.map((tick) => textWidth(tick.label))) + TICK_GAP);
    right = Math.max(width - RIGHT, left + 1);
    bands.range([left, right]);
    const half = bands.bandwidth() / 2;
    xTicks = thinTicks(
      domain.map((key) => {
        const label = category.tick(firstOf.get(key));
        const size = textWidth(label);
        return { label, size, position: clamp((bands(key) ?? left) + half, size, width) };
      }),
    ).map(({ label, position }) => ({ label, position }));
    value = (number) => scale(number);
  } else {
    const labels = domain.map((key) => category.tick(firstOf.get(key)));
    const room = Math.max(0, width * LABEL_SHARE - TICK_GAP);
    const shortened = labels.map((label) => shorten(label, room));
    left = Math.ceil(Math.max(0, ...shortened.map((label) => textWidth(label))) + TICK_GAP);
    right = Math.max(width - RIGHT, left + 1);
    bands.range([top, bottom]);
    const half = bands.bandwidth() / 2;
    yTicks = thinTicks(
      domain.map((key, index) => ({
        // Compared in full: two categories that shorten to the same text are still two labels.
        label: labels[index] ?? '',
        shown: shortened[index] ?? '',
        size: TICK_FONT_SIZE,
        position: round((bands(key) ?? top) + half),
      })),
    ).map(({ shown, position }) => ({ label: shown, position }));
    const count = Math.max(2, Math.floor((right - left) / X_SPACING));
    const scale = scaleLinear().domain([low, high]).nice(count).range([left, right]);
    const fitted = fitTicks(
      (ticks) => scale.ticks(ticks),
      count,
      () => formatValue,
      (tick, label) => {
        const size = textWidth(label);
        return { label, position: clamp(scale(tick), size, width), size };
      },
      exact,
    );
    xTicks = fitted.ticks;
    // Lines sit at the values the labels name, where the end labels were moved to stay inside the SVG.
    grid = { axis: 'x', lines: fitted.values.map((tick) => round(scale(tick))) };
    value = (number) => scale(number);
  }

  return {
    width,
    height,
    plot: { left, top, right, bottom },
    xTicks,
    yTicks,
    grid,
    orientation,
    order,
    band: (raw) => {
      const key = category.key(raw);
      return key === undefined ? undefined : bands(key);
    },
    bandwidth: bands.bandwidth(),
    step: bands.step(),
    value: (number) => round(value(number)),
    formatPoint: category.point,
    formatValue,
  };
}

/** Where a bar sits along the value axis, in values. */
export interface BarSpan {
  /** Where it starts: zero, or the end of the bar it is stacked on. */
  base: number;
  /** Where it ends: its value, or the running total. */
  end: number;
  /** Whether its end is free: only the outermost bar of a stack, on each side of zero, has a rounded end. */
  outer: boolean;
}

/**
 * The span of every bar, by series then by datum, null for a gap. Grouped, each goes from zero to its value. Stacked,
 * each starts at the running total of the series before it with the same sign: positive values stack up from zero and
 * negative ones down, so a bar's length is always its own value.
 */
export function barSpans(series: readonly (readonly (number | null)[])[], stacked: boolean): (BarSpan | null)[][] {
  if (!stacked)
    return series.map((values) =>
      values.map((value) => (value === null ? null : { base: 0, end: value, outer: true })),
    );
  const totals = new Map<string, { total: number; last: BarSpan | undefined }>();
  return series.map((values) =>
    values.map((value, at) => {
      if (value === null) return null;
      const side = `${at}${value < 0 ? '-' : '+'}`;
      const { total, last } = totals.get(side) ?? { total: 0, last: undefined };
      const span: BarSpan = { base: total, end: total + value, outer: value !== 0 };
      // A bar with a length takes the outer end from the one under it; a zero draws nothing and leaves it.
      if (span.outer && last) last.outer = false;
      totals.set(side, { total: span.end, last: span.outer ? span : last });
      return span;
    }),
  );
}

/**
 * The box of one bar, in px. Grouped series share the band, `slot` telling which part is this one's. A stacked bar
 * gives up the gap at its base, so its end stays at the running total; a thin one keeps half of its length.
 */
export function barBox(layout: BarLayout, start: number, span: BarSpan, slot: { index: number; count: number }): Box {
  const gap = Math.min(BAR_GAP, (layout.bandwidth / slot.count) * 0.2);
  const thickness = round((layout.bandwidth - gap * (slot.count - 1)) / slot.count);
  const across = round(start + slot.index * (thickness + gap));
  const end = layout.value(span.end);
  let base = layout.value(span.base);
  if (span.base !== 0) base += Math.sign(end - base) * Math.min(BAR_GAP, Math.abs(end - base) / 2);
  const from = round(Math.min(base, end));
  const length = round(Math.abs(end - base));
  return layout.orientation === 'vertical'
    ? { x: across, y: from, width: thickness, height: length }
    : { x: from, y: across, width: length, height: thickness };
}
