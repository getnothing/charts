import { layoutCartesian, xScaleKind } from './layout.ts';
import type { AxisTick, LayoutInput } from './layout.ts';
import { TICK_FONT_SIZE, TICK_GAP, textWidth, thinTicks } from './ticks.ts';

const months = (count: number, from = Date.UTC(2026, 0, 1)): Date[] =>
  Array.from({ length: count }, (_, index) => {
    const date = new Date(from);
    date.setUTCMonth(date.getUTCMonth() + index);
    return date;
  });

const layout = (input: Partial<LayoutInput> = {}) =>
  layoutCartesian({ xValues: [1, 2, 3], yValues: [10, 20, 30], width: 640, height: 240, locale: 'en-US', ...input });

/** The smallest space between neighbouring labels, from the same width estimate the frame uses. */
function smallestGap(ticks: AxisTick[], size: (tick: AxisTick) => number): number {
  let gap = Number.POSITIVE_INFINITY;
  for (let index = 1; index < ticks.length; index++) {
    const [a, b] = [ticks[index - 1]!, ticks[index]!];
    gap = Math.min(gap, Math.abs(b.position - a.position) - (size(a) + size(b)) / 2);
  }
  return gap;
}

describe('ticks', () => {
  it('estimates label widths from their characters, tabular digits at 0.6em', () => {
    expect(textWidth('0000')).toBeCloseTo(4 * 0.6 * TICK_FONT_SIZE);
    expect(textWidth('Mar')).toBeGreaterThan(textWidth('1.2'));
    expect(textWidth('')).toBe(0);
  });

  it('keeps every k-th tick, for the smallest k that leaves the gap', () => {
    const ticks = Array.from({ length: 7 }, (_, index) => ({ position: index * 20, size: 16 }));
    // 20px apart with 16px labels leaves 4px: every other tick leaves 24px.
    expect(thinTicks(ticks).map((tick) => tick.position)).toEqual([0, 40, 80, 120]);
    expect(thinTicks(ticks, 4)).toHaveLength(7);
    expect(
      thinTicks([
        { position: 0, size: 100 },
        { position: 10, size: 100 },
      ]),
    ).toHaveLength(1);
    expect(thinTicks([])).toEqual([]);
  });

  it('treats two equal neighbouring labels as a collision', () => {
    const ticks = ['0', '1', '1', '2', '2'].map((label, index) => ({ label, position: index * 100, size: 10 }));
    expect(thinTicks(ticks).map((tick) => tick.label)).toEqual(['0', '1', '2']);
  });
});

describe('layoutCartesian', () => {
  it('picks the x scale from the first usable value', () => {
    expect(xScaleKind([null, new Date(0), 1])).toBe('time');
    expect(xScaleKind([undefined, 3, 'a'])).toBe('linear');
    expect(xScaleKind(['Q1', 'Q2'])).toBe('band');
    expect(xScaleKind([new Date(Number.NaN), Number.NaN, 'a'])).toBe('band');
    expect(xScaleKind([])).toBe('band');
  });

  it('starts the y axis at zero, with nice ticks formatted with Intl', () => {
    const { yTicks, plot } = layout({ yValues: [1200, 3400, 2800], format: { value: { notation: 'compact' } } });
    expect(yTicks[0]).toEqual({ label: '0', position: plot.bottom });
    expect(yTicks.at(-1)?.position).toBe(plot.top);
    expect(yTicks.map((tick) => tick.label)).toContain('2K');
  });

  it('reaches below zero for negative values', () => {
    const { yTicks } = layout({ yValues: [-5, 12] });
    expect(Number(yTicks[0]?.label.replace('−', '-'))).toBeLessThan(0);
    expect(yTicks.map((tick) => tick.label)).toContain('0');
  });

  it('makes room on the left for the widest y label, plus the gap', () => {
    const { plot, yTicks } = layout({ yValues: [0, 1_000_000] });
    const widest = Math.max(...yTicks.map((tick) => textWidth(tick.label)));
    expect(plot.left).toBe(Math.ceil(widest + TICK_GAP));
  });

  it.each([160, 240, 320, 480, 640, 960, 1280])('never lets labels come closer than 8px, at %ipx', (width) => {
    const size = (tick: AxisTick) => textWidth(tick.label);
    const time = layout({ xValues: months(36), width });
    const linear = layout({ xValues: Array.from({ length: 500 }, (_, index) => index * 1000), width });
    const band = layout({ xValues: ['North', 'South', 'East', 'West', 'Central', 'Overseas', 'Online'], width });
    for (const { xTicks, yTicks } of [time, linear, band]) {
      expect(xTicks.length).toBeGreaterThan(0);
      expect(smallestGap(xTicks, size)).toBeGreaterThanOrEqual(TICK_GAP);
      expect(smallestGap(yTicks, () => TICK_FONT_SIZE)).toBeGreaterThanOrEqual(TICK_GAP);
      // And inside the SVG at both ends, to the hundredth of a pixel positions are rounded to.
      for (const tick of xTicks) {
        expect(tick.position - size(tick) / 2).toBeGreaterThanOrEqual(-0.01);
        expect(tick.position + size(tick) / 2).toBeLessThanOrEqual(width + 0.01);
      }
    }
  });

  it('labels dates by the tick step, in UTC', () => {
    const year = layout({ xValues: months(12) });
    expect(year.xKind).toBe('time');
    expect(year.xTicks[0]?.label).toBe('Jan');
    const years = layout({ xValues: months(48) });
    expect(years.xTicks.map((tick) => tick.label)).toContain('2027');
    const days = layout({ xValues: [new Date('2026-03-01'), new Date('2026-03-10')] });
    expect(days.xTicks[0]?.label).toBe('Mar 1');
  });

  it('takes the x format and locale given', () => {
    const { xTicks } = layout({ xValues: months(12), locale: 'fr-FR', format: { x: { month: 'long' } } });
    expect(xTicks[0]?.label).toBe('janvier');
    const numbers = layout({ xValues: [2020, 2021, 2022, 2023], format: { x: { useGrouping: false } } });
    expect(numbers.xTicks.map((tick) => tick.label)).toContain('2021');
  });

  describe('when the format is coarser than the tick step', () => {
    const labels = (ticks: AxisTick[]) => ticks.map((tick) => tick.label);

    it('labels each y gridline with its own value, once', () => {
      const { yTicks, y } = layout({ yValues: [0.4, 1.2, 2], format: { value: { maximumFractionDigits: 0 } } });
      // Not 0, 1, 1, 2, 2: the gridlines at 0.5 and 1.5 would read 1 and 2.
      expect(labels(yTicks)).toEqual(['0', '1', '2']);
      for (const tick of yTicks) expect(tick.position).toBe(Math.round(y(Number(tick.label)) * 100) / 100);
    });

    it('labels each x tick of a linear axis with its own value, once', () => {
      const { xTicks, x } = layout({
        xValues: [0.3, 0.9, 1.6, 2.7],
        width: 960,
        format: { x: { maximumFractionDigits: 0 } },
      });
      expect(new Set(labels(xTicks)).size).toBe(xTicks.length);
      expect(xTicks.length).toBeGreaterThan(1);
      for (const tick of xTicks) expect(tick.position).toBe(Math.round(x(Number(tick.label))! * 100) / 100);
    });

    it('never repeats a date label in neighbouring x ticks', () => {
      const { xTicks } = layout({ xValues: months(30), width: 960, format: { x: { year: 'numeric' } } });
      expect(labels(xTicks)).toEqual(['2026', '2027', '2028']);
    });

    it('keeps the true labels of other formats', () => {
      const percent = layout({ yValues: [0, 0.25], format: { value: { style: 'percent' } } });
      expect(new Set(labels(percent.yTicks)).size).toBe(percent.yTicks.length);
      expect(labels(percent.yTicks)).not.toContain('13%');
      const significant = layout({ yValues: [0, 3], format: { value: { minimumSignificantDigits: 2 } } });
      expect(labels(significant.yTicks)).toContain('1.0');
    });
  });

  it('orders a time or linear axis by x, and keeps data order on a band axis', () => {
    expect(layout({ xValues: [3, 1, 'x', 2] }).order).toEqual([1, 3, 0]);
    expect(layout({ xValues: ['b', 'a', null, 'c'] }).order).toEqual([0, 1, 3]);
  });

  it('places a band value in the middle of its band', () => {
    const { x, step, plot } = layout({ xValues: ['a', 'b'] });
    expect(step).toBe((plot.right - plot.left) / 2);
    expect(x('a')).toBe(plot.left + step / 2);
    expect(x('z')).toBeUndefined();
  });

  it('centres a single x value', () => {
    const { x, plot } = layout({ xValues: [new Date('2026-01-01')] });
    expect(x(new Date('2026-01-01'))).toBe((plot.left + plot.right) / 2);
  });

  it('draws an empty frame without values', () => {
    const { yTicks, xTicks } = layout({ xValues: [], yValues: [] });
    expect(yTicks.map((tick) => tick.label)).toContain('1');
    expect(xTicks).toEqual([]);
  });
});
