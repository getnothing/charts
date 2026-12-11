import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

import { DEFAULT_WIDTH } from '../../cartesian/use-width.ts';
import { LineChart } from './line-chart.tsx';
import type { LineChartProps } from './line-chart.tsx';

const css = readFileSync(join(import.meta.dirname, '..', '..', 'cartesian', 'cartesian.css'), 'utf8');

interface Row {
  month: Date;
  revenue: number | null;
  costs: number;
  label: string;
}

const rows: Row[] = [
  { month: new Date('2026-01-01'), revenue: 1200, costs: 800, label: 'Jan' },
  { month: new Date('2026-02-01'), revenue: 1500, costs: 900, label: 'Feb' },
  { month: new Date('2026-03-01'), revenue: 1100, costs: 950, label: 'Mar' },
  { month: new Date('2026-04-01'), revenue: 1800, costs: 1000, label: 'Apr' },
];

const series: LineChartProps<Row>['series'] = [
  { key: 'revenue', label: 'Revenue' },
  { key: 'costs', label: 'Costs' },
];

function Chart(props: Partial<LineChartProps<Row>>) {
  return <LineChart title="Revenue and costs" data={rows} x="month" series={series} locale="en-US" {...props} />;
}

const query = <T extends Element>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`nothing matches ${selector}`);
  return element;
};
const all = (selector: string): Element[] => [...document.querySelectorAll(selector)];
const texts = (selector: string): string[] => all(selector).map((element) => element.textContent);

/** A ResizeObserver the test drives: `resize(width)` calls back every observer. */
function stubResizeObserver() {
  const observers = new Set<{ callback: ResizeObserverCallback; disconnected: boolean }>();
  class Stub {
    entry: { callback: ResizeObserverCallback; disconnected: boolean };
    constructor(callback: ResizeObserverCallback) {
      this.entry = { callback, disconnected: false };
      observers.add(this.entry);
    }
    observe() {}
    unobserve() {}
    disconnect() {
      this.entry.disconnected = true;
      observers.delete(this.entry);
    }
  }
  vi.stubGlobal('ResizeObserver', Stub);
  return {
    observers,
    resize(width: number) {
      act(() => {
        for (const { callback } of observers)
          callback([{ contentRect: { width } } as ResizeObserverEntry], {} as ResizeObserver);
      });
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LineChart', () => {
  describe('name and description', () => {
    it('is a group labelled by its title and described by its description', () => {
      render(<Chart description="Revenue grew 50 % over the quarter." />);
      const group = screen.getByRole('group', { name: 'Revenue and costs' });
      expect(group.tagName).toBe('FIGURE');
      expect(group).toHaveAccessibleDescription('Revenue grew 50 % over the quarter.');
      expect(group).toHaveClass('nt-chart', 'nt-line-chart');
    });

    it('has no description when none is given', () => {
      render(<Chart />);
      expect(screen.getByRole('group')).not.toHaveAttribute('aria-describedby');
      expect(document.querySelector('.nt-chart-description')).toBeNull();
    });

    it('hides the drawing until points have names (UIL-182)', () => {
      render(<Chart />);
      expect(query('svg.nt-chart-svg')).toHaveAttribute('aria-hidden', 'true');
    });
  });

  describe('frame', () => {
    it('draws a horizontal grid only, and no axis or tick lines', () => {
      render(<Chart />);
      const lines = all('svg line');
      expect(lines.length).toBeGreaterThan(1);
      for (const line of lines) {
        expect(line).toHaveClass('nt-chart-grid-line');
        expect(line.getAttribute('y1')).toBe(line.getAttribute('y2'));
        // On a half pixel: a crisp 1px line.
        expect(Number(line.getAttribute('y1')) % 1).toBe(0.5);
      }
    });

    it('labels the y axis from zero with Intl, in the format given', () => {
      render(<Chart format={{ value: { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 } }} />);
      const labels = texts('.nt-chart-axis[data-axis="y"] .nt-chart-tick');
      expect(labels[0]).toBe('€0');
      expect(labels).toContain('€2,000');
    });

    it('never repeats a y label when the format is coarser than the tick step, nor warns about keys', () => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const small = rows.map((row, index) => ({ ...row, revenue: [0.4, 1.2, 2, 1.6][index] ?? 0, costs: 0.5 }));
      render(<Chart data={small} format={{ value: { maximumFractionDigits: 0 } }} />);
      expect(texts('.nt-chart-axis[data-axis="y"] .nt-chart-tick')).toEqual(['0', '1', '2']);
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
    });

    it("formats in en-US by default, not the runtime's locale, so the server and the browser agree", () => {
      render(<Chart locale={undefined} />);
      expect(texts('.nt-chart-axis[data-axis="y"] .nt-chart-tick')).toContain('1,000');
      expect(texts('.nt-chart-axis[data-axis="x"] .nt-chart-tick')[0]).toBe('Jan');
    });

    it('labels dates on a UTC time axis', () => {
      render(<Chart />);
      expect(screen.getByRole('group')).toHaveAttribute('data-x-scale', 'time');
      expect(texts('.nt-chart-axis[data-axis="x"] .nt-chart-tick')).toEqual(['Jan', 'Feb', 'Mar', 'Apr']);
    });

    it('takes numbers as a linear axis and strings as categories', () => {
      const { rerender } = render(
        <LineChart
          title="T"
          data={[
            { x: 1, y: 2 },
            { x: 3, y: 4 },
          ]}
          x="x"
          series={[{ key: 'y', label: 'Y' }]}
        />,
      );
      expect(screen.getByRole('group')).toHaveAttribute('data-x-scale', 'linear');
      rerender(<Chart x="label" />);
      expect(screen.getByRole('group')).toHaveAttribute('data-x-scale', 'band');
      expect(texts('.nt-chart-axis[data-axis="x"] .nt-chart-tick')).toEqual(['Jan', 'Feb', 'Mar', 'Apr']);
    });
  });

  describe('series', () => {
    it('draws one line per series, with its own colour, dash array and marker', () => {
      render(<Chart />);
      const groups = all('.nt-chart-series');
      expect(groups.map((group) => group.getAttribute('data-series'))).toEqual(['1', '2']);
      expect(groups.map((group) => group.getAttribute('data-pattern'))).toEqual(['solid', 'dashed']);
      expect(groups.map((group) => group.getAttribute('data-marker'))).toEqual(['circle', 'square']);
      expect(all('.nt-chart-line')).toHaveLength(2);
    });

    it('takes a series colour, and starts the patterns over after five series', () => {
      const many = Array.from({ length: 6 }, () => ({ key: 'costs' as const, label: 'Costs' }));
      render(<Chart series={[...many.slice(0, 5), { ...many[5]!, color: 3 }]} />);
      const sixth = all('.nt-chart-series')[5];
      expect(sixth).toHaveAttribute('data-series', '3');
      expect(sixth).toHaveAttribute('data-pattern', 'solid');
      expect(sixth).toHaveAttribute('data-marker', 'circle');
      expect(all('.nt-chart-series').map((group) => group.getAttribute('data-pattern'))).toEqual([
        'solid',
        'dashed',
        'dotted',
        'dash-dot',
        'long-dash',
        'solid',
      ]);
    });

    it('breaks the line at a gap and marks a point with no neighbour', () => {
      const gappy = rows.map((row, index) => ({ ...row, revenue: index === 1 ? null : row.revenue }));
      render(<Chart data={gappy} series={[series[0]!]} curve="linear" />);
      // Jan alone, then Mar to Apr.
      expect(query('.nt-chart-line').getAttribute('d')?.match(/M/g)).toHaveLength(2);
      expect(query('.nt-chart-marker').getAttribute('d')?.match(/M/g)).toHaveLength(3);
    });

    it('drops markers when points crowd, except on isolated points', () => {
      const dense = Array.from({ length: 200 }, (_, index) => ({ x: index, y: index }));
      const { rerender } = render(<LineChart title="Dense" data={dense} x="x" series={[{ key: 'y', label: 'Y' }]} />);
      expect(document.querySelector('.nt-chart-marker')).toBeNull();
      // 6 has no neighbour: without its marker it would not show at all.
      const holed = dense.map((datum) => ({ ...datum, y: datum.x === 5 || datum.x === 7 ? null : datum.y }));
      rerender(<LineChart title="Dense" data={holed} x="x" series={[{ key: 'y', label: 'Y' }]} />);
      expect(query('.nt-chart-marker').getAttribute('d')?.match(/M/g)).toHaveLength(1);
    });

    it('draws the curve asked for', () => {
      const { rerender } = render(<Chart />);
      expect(screen.getByRole('group')).toHaveAttribute('data-curve', 'monotone');
      expect(query('.nt-chart-line').getAttribute('d')).toContain('C');
      rerender(<Chart curve="linear" />);
      expect(query('.nt-chart-line').getAttribute('d')).toMatch(/^M[\d.,]+(L[\d.,]+)+$/);
      rerender(<Chart curve="step" />);
      expect(query('.nt-chart-line').getAttribute('d')).toMatch(/H|V|L/);
    });

    it('draws only the frame without values', () => {
      render(<Chart data={[]} />);
      expect(screen.getByRole('group')).toHaveAttribute('data-empty', '');
      expect(all('.nt-chart-grid-line').length).toBeGreaterThan(0);
      expect(document.querySelector('.nt-chart-marker')).toBeNull();
    });

    it('passes native props and merges the class name', () => {
      render(<Chart className="revenue" data-testid="chart" />);
      expect(screen.getByTestId('chart')).toHaveClass('nt-chart', 'nt-line-chart', 'revenue');
    });
  });

  describe('sizing', () => {
    it('renders on the server at the default width, and hydrates without a mismatch', () => {
      const element = <Chart description="Q1" height={200} />;
      const html = renderToString(element);
      expect(html).toMatch(/^<figure role="group"/);
      expect(html).toContain(`width="${DEFAULT_WIDTH}" height="200" viewBox="0 0 ${DEFAULT_WIDTH} 200"`);
      expect(html).not.toContain('data-measured');
      const container = document.createElement('div');
      container.innerHTML = html;
      document.body.append(container);
      const errors: unknown[] = [];
      let root: Root | undefined;
      act(() => {
        root = hydrateRoot(container, element, { onRecoverableError: (error) => errors.push(error) });
      });
      expect(errors).toEqual([]);
      expect(container.innerHTML).toBe(html);
      act(() => root?.unmount());
      container.remove();
    });

    it('lays the chart out again for the width ResizeObserver measures', () => {
      const observer = stubResizeObserver();
      const { unmount } = render(<Chart />);
      expect(query('svg.nt-chart-svg')).toHaveAttribute('width', String(DEFAULT_WIDTH));
      observer.resize(320);
      expect(query('svg.nt-chart-svg')).toHaveAttribute('width', '320');
      expect(query('svg.nt-chart-svg')).toHaveAttribute('viewBox', '0 0 320 240');
      expect(screen.getByRole('group')).toHaveAttribute('data-measured', '');
      const gridRight = Number(query('.nt-chart-grid-line').getAttribute('x2'));
      expect(gridRight).toBeLessThanOrEqual(320);
      // A hidden container measures 0: the last layout stays.
      observer.resize(0);
      expect(query('svg.nt-chart-svg')).toHaveAttribute('width', '320');
      unmount();
      expect(observer.observers.size).toBe(0);
    });
  });

  describe('styles', () => {
    const rule = (selector: string): string => {
      const start = css.indexOf(`${selector} {`);
      if (start < 0) throw new Error(`no rule for ${selector}`);
      return css.slice(start, css.indexOf('}', start));
    };

    it('draws the grid dashed, in --nt-border at 50 %', () => {
      expect(rule('.nt-chart-grid-line')).toMatch(/stroke: var\(--nt-border\);[\s\S]*stroke-opacity: 0\.5;/);
      expect(rule('.nt-chart-grid-line')).toContain('stroke-dasharray: var(--nt-chart-grid-dash)');
    });

    it('sets ticks in --nt-text-subtle with tabular numbers, and lines at the stroke width', () => {
      expect(rule('.nt-chart-tick')).toMatch(/font-variant-numeric: tabular-nums;[\s\S]*fill: var\(--nt-text-subtle\)/);
      expect(rule('.nt-chart-line')).toContain('stroke-width: var(--nt-chart-stroke-width)');
    });

    it('gives every pattern but solid a dash array', () => {
      for (const pattern of ['dashed', 'dotted', 'dash-dot', 'long-dash'])
        expect(rule(`.nt-chart-series[data-pattern='${pattern}'] .nt-chart-line`)).toContain('stroke-dasharray');
    });

    it('switches to system colours under forced colours', () => {
      const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
      expect(forced).toMatch(/\.nt-chart-series\[data-series\] \{\s*color: CanvasText;/);
      expect(forced).toContain('stroke: GrayText');
      expect(forced).toMatch(/\.nt-chart-tick \{\s*fill: CanvasText;/);
    });
  });
});
