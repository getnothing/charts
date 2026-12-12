import { BAR_GAP, barBox, barSpans, layoutBars } from './bar-layout.ts';
import type { BarLayoutInput } from './bar-layout.ts';
import { textWidth } from './ticks.ts';

const layout = (input: Partial<BarLayoutInput> = {}) =>
  layoutBars({ categories: ['A', 'B', 'C'], values: [10, 20, 30], width: 640, height: 240, locale: 'en-US', ...input });
const labels = (ticks: readonly { label: string }[]) => ticks.map((tick) => tick.label);

describe('layoutBars, vertical', () => {
  it('puts the categories along x, in data order, in equal bands inside the plot', () => {
    const { plot, band, bandwidth, step, xTicks, order } = layout();
    expect(order).toEqual([0, 1, 2]);
    expect(labels(xTicks)).toEqual(['A', 'B', 'C']);
    const starts = ['A', 'B', 'C'].map((key) => band(key)!);
    expect(starts[1]! - starts[0]!).toBeCloseTo(step);
    expect(starts[2]! - starts[1]!).toBeCloseTo(step);
    expect(bandwidth).toBeLessThan(step);
    expect(starts[0]).toBeGreaterThan(plot.left);
    expect(starts[2]! + bandwidth).toBeLessThan(plot.right);
    // Each label sits under the middle of its band.
    expect(xTicks[1]?.position).toBeCloseTo(starts[1]! + bandwidth / 2, 1);
  });

  it('always holds zero on the value axis, at the bottom for positive values', () => {
    const { plot, value, yTicks } = layout({ values: [90, 100] });
    expect(value(0)).toBe(plot.bottom);
    expect(labels(yTicks)).toContain('0');
    expect(value(100)).toBeLessThan(value(0));
  });

  it('puts zero inside the plot when signs are mixed, and at the top when every value is negative', () => {
    const mixed = layout({ values: [-10, 20] });
    expect(mixed.value(0)).toBeGreaterThan(mixed.plot.top);
    expect(mixed.value(0)).toBeLessThan(mixed.plot.bottom);
    expect(mixed.value(-10)).toBeGreaterThan(mixed.value(0));
    const negative = layout({ values: [-10, -20] });
    expect(negative.value(0)).toBe(negative.plot.top);
  });

  it('makes dates categories in data order, short on the axis and in full in names', () => {
    const categories = [0, 1, 2].map((month) => new Date(Date.UTC(2026, month, 1)));
    const { xTicks, formatPoint } = layout({ categories });
    expect(labels(xTicks)).toEqual(['Jan', 'Feb', 'Mar']);
    expect(formatPoint(categories[2])).toBe('March 2026');
  });

  it('leaves out a datum whose category is not of the first kind', () => {
    const { order, band } = layout({ categories: ['A', null, 'C'] });
    expect(order).toEqual([0, 2]);
    expect(band(null)).toBeUndefined();
  });

  it('survives no data and non-finite values', () => {
    const { order, value, plot } = layout({ categories: [], values: [Number.NaN, Infinity] });
    expect(order).toEqual([]);
    expect(value(0)).toBe(plot.bottom);
  });
});

describe('layoutBars, horizontal', () => {
  const horizontal = (input: Partial<BarLayoutInput> = {}) => layout({ orientation: 'horizontal', ...input });

  it('puts the categories down y, the first at the top, and the values along x', () => {
    const { band, value, plot, yTicks, xTicks } = horizontal();
    expect(labels(yTicks)).toEqual(['A', 'B', 'C']);
    expect(band('A')).toBeLessThan(band('B')!);
    expect(value(0)).toBe(plot.left);
    expect(value(30)).toBeGreaterThan(value(0));
    expect(labels(xTicks)).toContain('0');
  });

  it('draws the grid across the value axis: a vertical line at each value, not at its moved label', () => {
    const { grid, value, xTicks } = horizontal({ values: [10, 1000] });
    expect(grid?.axis).toBe('x');
    expect(grid?.lines).toEqual(xTicks.map((tick) => value(Number(tick.label.replace(',', '')))));
  });

  it('shortens a long category label to 40 % of the width, and keeps it whole in names', () => {
    const long = 'A category with a very long name that cannot fit on a phone';
    const { yTicks, plot, formatPoint } = horizontal({ categories: [long, 'B'], width: 320 });
    expect(yTicks[0]?.label).toMatch(/…$/);
    expect(textWidth(yTicks[0]!.label)).toBeLessThanOrEqual(128);
    expect(plot.left).toBeLessThanOrEqual(129);
    expect(formatPoint(long)).toBe(long);
  });

  it('keeps every label when different categories shorten to the same text', () => {
    const categories = ['north', 'south', 'west'].map((end) => `Regional distribution centre ${end}`);
    const { yTicks } = horizontal({ categories, width: 320 });
    expect(yTicks).toHaveLength(3);
  });
});

describe('barSpans', () => {
  it('grouped: every bar goes from zero to its value and is an outer bar; a gap has none', () => {
    expect(
      barSpans(
        [
          [3, null],
          [-2, 0],
        ],
        false,
      ),
    ).toEqual([
      [{ base: 0, end: 3, outer: true }, null],
      [
        { base: 0, end: -2, outer: true },
        { base: 0, end: 0, outer: true },
      ],
    ]);
  });

  it('stacked: each series starts where the one before it ends; only the last is outer', () => {
    expect(barSpans([[3], [2], [1]], true).map(([span]) => span)).toEqual([
      { base: 0, end: 3, outer: false },
      { base: 3, end: 5, outer: false },
      { base: 5, end: 6, outer: true },
    ]);
  });

  it('stacked: negative values stack down from zero, apart from the positive ones, with an outer end each', () => {
    expect(barSpans([[3], [-2], [1], [-4]], true).map(([span]) => span)).toEqual([
      { base: 0, end: 3, outer: false },
      { base: 0, end: -2, outer: false },
      { base: 3, end: 4, outer: true },
      { base: -2, end: -6, outer: true },
    ]);
  });

  it('stacked: gaps and zeros never take the outer end from the last bar with a length', () => {
    expect(barSpans([[3], [null], [0]], true).map(([span]) => span)).toEqual([
      { base: 0, end: 3, outer: true },
      null,
      { base: 3, end: 3, outer: false },
    ]);
  });
});

describe('barBox', () => {
  const bars = layout({ values: [-30, 30] });
  const start = bars.band('A')!;

  it('shares the band between grouped series, with a gap between neighbours', () => {
    const span = { base: 0, end: 30, outer: true };
    const boxes = [0, 1, 2].map((index) => barBox(bars, start, span, { index, count: 3 }));
    expect(boxes[0]?.x).toBeCloseTo(start, 1);
    expect(boxes[1]!.x - (boxes[0]!.x + boxes[0]!.width)).toBeCloseTo(BAR_GAP, 1);
    expect(boxes[2]!.x + boxes[2]!.width).toBeCloseTo(start + bars.bandwidth, 1);
  });

  it('grows from zero: up for a positive value, down for a negative one', () => {
    const slot = { index: 0, count: 1 };
    const up = barBox(bars, start, { base: 0, end: 30, outer: true }, slot);
    const down = barBox(bars, start, { base: 0, end: -30, outer: true }, slot);
    expect(up.y + up.height).toBeCloseTo(bars.value(0));
    expect(up.y).toBeCloseTo(bars.value(30));
    expect(down.y).toBeCloseTo(bars.value(0));
    expect(down.y + down.height).toBeCloseTo(bars.value(-30));
  });

  it('takes the gap between stacked bars from the base, so each end stays at its running total', () => {
    const box = barBox(bars, start, { base: 10, end: 20, outer: true }, { index: 0, count: 1 });
    expect(box.y).toBeCloseTo(bars.value(20));
    expect(box.y + box.height).toBeCloseTo(bars.value(10) - BAR_GAP);
    // A thin bar keeps at least half of its length.
    const thin = barBox(bars, start, { base: 10, end: 10.1, outer: true }, { index: 0, count: 1 });
    expect(thin.height).toBeGreaterThan(0);
  });

  it('turns the box when the bars are horizontal', () => {
    const turned = layout({ values: [-30, 30], orientation: 'horizontal' });
    const box = barBox(turned, turned.band('B')!, { base: 0, end: -30, outer: true }, { index: 0, count: 1 });
    expect(box.x).toBeCloseTo(turned.value(-30));
    expect(box.x + box.width).toBeCloseTo(turned.value(0));
    expect(box.y).toBeCloseTo(turned.band('B')!, 1);
    expect(box.height).toBeCloseTo(turned.bandwidth, 1);
  });
});
