import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Dialog, DialogContent, DialogTitle } from '@getnothing/ui';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

import { DEFAULT_WIDTH } from '../../cartesian/use-width.ts';
import { LineChart } from './line-chart.tsx';
import type { LineChartProps } from './line-chart.tsx';

const css = readFileSync(join(import.meta.dirname, '..', '..', 'cartesian', 'cartesian.css'), 'utf8');
const interactionCss = readFileSync(join(import.meta.dirname, '..', '..', 'cartesian', 'interaction.css'), 'utf8');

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
const chart = (): HTMLElement => screen.getByRole('group', { name: 'Revenue and costs' });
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
      expect(chart()).not.toHaveAttribute('aria-describedby');
      expect(document.querySelector('.nt-chart-description')).toBeNull();
    });

    it('shows assistive technology the named points only, not the drawing around them', () => {
      render(<Chart />);
      expect(query('svg.nt-chart-svg')).toHaveAttribute('role', 'none');
      for (const part of all('.nt-chart-grid, .nt-chart-axis, .nt-chart-marks'))
        expect(part).toHaveAttribute('aria-hidden', 'true');
      expect(screen.getByRole('group', { name: 'Data points' })).toBeInTheDocument();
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
      expect(chart()).toHaveAttribute('data-x-scale', 'time');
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
      expect(screen.getByRole('group', { name: 'T' })).toHaveAttribute('data-x-scale', 'linear');
      rerender(<Chart x="label" />);
      expect(chart()).toHaveAttribute('data-x-scale', 'band');
      expect(texts('.nt-chart-axis[data-axis="x"] .nt-chart-tick')).toEqual(['Jan', 'Feb', 'Mar', 'Apr']);
    });
  });

  describe('series', () => {
    it('draws one line per series, with its own colour, dash array and marker', () => {
      render(<Chart />);
      const groups = all('.nt-chart-marks .nt-chart-series');
      expect(groups.map((group) => group.getAttribute('data-series'))).toEqual(['1', '2']);
      expect(groups.map((group) => group.getAttribute('data-pattern'))).toEqual(['solid', 'dashed']);
      expect(groups.map((group) => group.getAttribute('data-marker'))).toEqual(['circle', 'square']);
      expect(all('.nt-chart-marks .nt-chart-line')).toHaveLength(2);
    });

    it('takes a series colour, and starts the patterns over after five series', () => {
      const many = Array.from({ length: 6 }, () => ({ key: 'costs' as const, label: 'Costs' }));
      render(<Chart series={[...many.slice(0, 5), { ...many[5]!, color: 3 }]} />);
      const sixth = all('.nt-chart-marks .nt-chart-series')[5];
      expect(sixth).toHaveAttribute('data-series', '3');
      expect(sixth).toHaveAttribute('data-pattern', 'solid');
      expect(sixth).toHaveAttribute('data-marker', 'circle');
      expect(all('.nt-chart-marks .nt-chart-series').map((group) => group.getAttribute('data-pattern'))).toEqual([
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
      expect(query('.nt-chart-marks .nt-chart-line').getAttribute('d')?.match(/M/g)).toHaveLength(2);
      expect(query('.nt-chart-marks .nt-chart-marker').getAttribute('d')?.match(/M/g)).toHaveLength(3);
    });

    it('drops markers when points crowd, except on isolated points', () => {
      const dense = Array.from({ length: 200 }, (_, index) => ({ x: index, y: index }));
      const { rerender } = render(<LineChart title="Dense" data={dense} x="x" series={[{ key: 'y', label: 'Y' }]} />);
      expect(document.querySelector('.nt-chart-marks .nt-chart-marker')).toBeNull();
      // 6 has no neighbour: without its marker it would not show at all.
      const holed = dense.map((datum) => ({ ...datum, y: datum.x === 5 || datum.x === 7 ? null : datum.y }));
      rerender(<LineChart title="Dense" data={holed} x="x" series={[{ key: 'y', label: 'Y' }]} />);
      expect(query('.nt-chart-marks .nt-chart-marker').getAttribute('d')?.match(/M/g)).toHaveLength(1);
    });

    it('draws the curve asked for', () => {
      const { rerender } = render(<Chart />);
      expect(chart()).toHaveAttribute('data-curve', 'monotone');
      expect(query('.nt-chart-marks .nt-chart-line').getAttribute('d')).toContain('C');
      rerender(<Chart curve="linear" />);
      expect(query('.nt-chart-marks .nt-chart-line').getAttribute('d')).toMatch(/^M[\d.,]+(L[\d.,]+)+$/);
      rerender(<Chart curve="step" />);
      expect(query('.nt-chart-marks .nt-chart-line').getAttribute('d')).toMatch(/H|V|L/);
    });

    it('draws only the frame without values', () => {
      render(<Chart data={[]} />);
      expect(chart()).toHaveAttribute('data-empty', '');
      expect(all('.nt-chart-grid-line').length).toBeGreaterThan(0);
      expect(document.querySelector('.nt-chart-marks .nt-chart-marker')).toBeNull();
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
      // Hydrated as rendered, then RovingFocus moved the tab stop from the points' group to the first point.
      expect(container.querySelector('.nt-chart-points')).toHaveAttribute('tabindex', '-1');
      expect(container.querySelector('[data-point="0-0"]')).toHaveAttribute('tabindex', '0');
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
      expect(chart()).toHaveAttribute('data-measured', '');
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

  describe('patterns', () => {
    const looks = () =>
      all('.nt-chart-marks .nt-chart-series').map(
        (group) => `${group.getAttribute('data-pattern')}/${group.getAttribute('data-marker')}`,
      );

    it('gives each series its own pattern by default when there is more than one', () => {
      render(<Chart />);
      expect(looks()).toEqual(['solid/circle', 'dashed/square']);
      expect(chart()).toHaveAttribute('data-patterns', '');
    });

    it('leaves a single series plain by default, and patterns it with "always"', () => {
      const { rerender } = render(<Chart series={[series[1]!]} />);
      expect(chart()).not.toHaveAttribute('data-patterns');
      rerender(<Chart series={[series[1]!]} patterns="always" />);
      expect(chart()).toHaveAttribute('data-patterns', '');
    });

    it('draws every series solid with circle markers with "never"', () => {
      render(<Chart patterns="never" />);
      expect(looks()).toEqual(['solid/circle', 'solid/circle']);
      expect(chart()).not.toHaveAttribute('data-patterns');
    });
  });

  describe('legend', () => {
    it('has one button per series, pressed while the series shows, with its swatch', () => {
      render(<Chart />);
      const list = screen.getByRole('list', { name: 'Legend' });
      const buttons = within(list).getAllByRole('button');
      expect(buttons.map((button) => button.textContent)).toEqual(['Revenue', 'Costs']);
      for (const button of buttons) expect(button).toHaveAttribute('aria-pressed', 'true');
      expect(buttons[1]?.querySelector('.nt-chart-series')).toHaveAttribute('data-pattern', 'dashed');
    });

    it('toggles a series with a click, Enter or Space, and dims it', async () => {
      const user = userEvent.setup();
      render(<Chart />);
      const revenue = screen.getByRole('button', { name: 'Revenue' });
      const marks = () => all('.nt-chart-marks .nt-chart-series');
      await user.click(revenue);
      expect(revenue).toHaveAttribute('aria-pressed', 'false');
      expect(marks()[0]).toHaveAttribute('data-hidden', '');
      revenue.focus();
      await user.keyboard('{Enter}');
      expect(revenue).toHaveAttribute('aria-pressed', 'true');
      expect(marks()[0]).not.toHaveAttribute('data-hidden');
      await user.keyboard(' ');
      expect(revenue).toHaveAttribute('aria-pressed', 'false');
    });

    it('keeps the last visible series on: aria-disabled, focusable, and says why', async () => {
      const user = userEvent.setup();
      render(<Chart labels={{ lastVisible: 'One series stays.' }} />);
      const costs = screen.getByRole('button', { name: 'Costs' });
      expect(costs).not.toHaveAttribute('aria-disabled');
      await user.click(screen.getByRole('button', { name: 'Revenue' }));
      expect(costs).toHaveAttribute('aria-disabled', 'true');
      expect(costs).not.toBeDisabled();
      expect(costs).toHaveAccessibleDescription('One series stays.');
      await user.click(costs);
      expect(costs).toHaveAttribute('aria-pressed', 'true');
    });

    it('shows no legend for a single series', () => {
      render(<Chart series={[series[0]!]} />);
      expect(screen.queryByRole('list')).toBeNull();
    });
  });

  describe('data points', () => {
    const focused = () => document.activeElement;

    it('is one tab stop, named with the x value and every visible series value', async () => {
      const user = userEvent.setup();
      render(<Chart />);
      const points = screen.getByRole('group', { name: 'Data points' });
      expect(within(points).getAllByRole('img')).toHaveLength(8);
      await user.click(screen.getByRole('button', { name: 'Costs' }));
      await user.click(screen.getByRole('button', { name: 'Costs' }));
      await user.tab();
      expect(focused()).toHaveAccessibleName('January 2026: Revenue 1,200; Costs 800');
      expect(focused()).toHaveClass('nt-chart-point');
      await user.tab();
      expect(focused()).toBe(screen.getByRole('button', { name: 'Show data' }));
      await user.tab({ shift: true });
      expect(focused()).toHaveAccessibleName('January 2026: Revenue 1,200; Costs 800');
    });

    it('moves along x with Left and Right, and to the ends with Home and End', async () => {
      const user = userEvent.setup();
      render(<Chart />);
      act(() => query<SVGElement>('[data-point="0-0"]').focus());
      await user.keyboard('{ArrowRight}');
      expect(focused()).toHaveAccessibleName('February 2026: Revenue 1,500; Costs 900');
      await user.keyboard('{End}');
      expect(focused()).toHaveAttribute('data-point', '0-3');
      await user.keyboard('{ArrowRight}');
      expect(focused()).toHaveAttribute('data-point', '0-3');
      await user.keyboard('{Home}');
      expect(focused()).toHaveAttribute('data-point', '0-0');
      await user.keyboard('{ArrowLeft}');
      expect(focused()).toHaveAttribute('data-point', '0-0');
    });

    it('moves between series with Up and Down', async () => {
      const user = userEvent.setup();
      render(<Chart />);
      act(() => query<SVGElement>('[data-point="0-2"]').focus());
      await user.keyboard('{ArrowDown}');
      expect(focused()).toHaveAttribute('data-point', '1-2');
      await user.keyboard('{ArrowDown}');
      expect(focused()).toHaveAttribute('data-point', '1-2');
      await user.keyboard('{ArrowUp}');
      expect(focused()).toHaveAttribute('data-point', '0-2');
      // The tab stop follows the focus.
      expect(focused()).toHaveAttribute('tabindex', '0');
      expect(query('[data-point="0-0"]')).toHaveAttribute('tabindex', '-1');
    });

    it('skips gaps and hidden series, and leaves hidden series out of the names', async () => {
      const user = userEvent.setup();
      const gappy = rows.map((row, index) => ({ ...row, revenue: index === 1 ? null : row.revenue }));
      render(<Chart data={gappy} />);
      act(() => query<SVGElement>('[data-point="0-0"]').focus());
      await user.keyboard('{ArrowRight}');
      expect(focused()).toHaveAttribute('data-point', '0-2');
      expect(query('[data-point="1-1"]')).toHaveAccessibleName('February 2026: Costs 900');
      await user.click(screen.getByRole('button', { name: 'Revenue' }));
      expect(document.querySelector('[data-point^="0-"]')).toBeNull();
      expect(query('[data-point="1-0"]')).toHaveAccessibleName('January 2026: Costs 800');
    });

    it('says which series a point belongs to, so Up and Down are heard', async () => {
      const user = userEvent.setup();
      render(<Chart />);
      // The ADR-022 name stays shared by the points at one x; the description tells them apart.
      expect(query('[data-point="0-2"]')).toHaveAccessibleName('March 2026: Revenue 1,100; Costs 950');
      expect(query('[data-point="1-2"]')).toHaveAccessibleName('March 2026: Revenue 1,100; Costs 950');
      expect(query('[data-point="0-2"]')).toHaveAccessibleDescription('Revenue');
      expect(query('[data-point="1-2"]')).toHaveAccessibleDescription('Costs');
      act(() => query<SVGElement>('[data-point="0-2"]').focus());
      await user.keyboard('{ArrowDown}');
      expect(focused()).toHaveAccessibleDescription('Costs');
    });

    it('formats the names like the chart', () => {
      render(<Chart format={{ value: { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 } }} />);
      expect(query('[data-point="1-3"]')).toHaveAccessibleName('April 2026: Revenue €1,800; Costs €1,000');
    });
  });

  describe('tooltip', () => {
    const tooltip = () => document.querySelector('.nt-chart-tooltip');
    const rowsOf = () => all('.nt-chart-tooltip-row').map((row) => row.textContent);

    it('opens on focus with the x value and each visible series, aria-hidden, and Escape hides it', async () => {
      const user = userEvent.setup();
      render(<Chart />);
      expect(tooltip()).toBeNull();
      act(() => query<SVGElement>('[data-point="1-1"]').focus());
      expect(tooltip()).toHaveAttribute('aria-hidden', 'true');
      expect(tooltip()).toHaveClass('nt-popover-content');
      expect(query('.nt-chart-tooltip-title')).toHaveTextContent('February 2026');
      expect(rowsOf()).toEqual(['Revenue1,500', 'Costs900']);
      expect(query('.nt-chart-tooltip-row[data-active]')).toHaveTextContent('Costs');
      await user.keyboard('{Escape}');
      expect(tooltip()).toBeNull();
      // Moving on opens it again.
      await user.keyboard('{ArrowRight}');
      expect(query('.nt-chart-tooltip-title')).toHaveTextContent('March 2026');
    });

    it('opens the same tooltip on hover as on focus, and closes when the pointer leaves', () => {
      render(<Chart />);
      const point = query<SVGCircleElement>('[data-point="1-2"]');
      act(() => point.focus());
      const onFocus = tooltip()?.innerHTML;
      act(() => point.blur());
      expect(tooltip()).toBeNull();
      // jsdom lays nothing out: the SVG box is empty, so client coordinates are the drawing's.
      const layer = query('.nt-chart-interaction');
      fireEvent.pointerMove(layer, {
        clientX: Number(point.getAttribute('cx')) + 3,
        clientY: Number(point.getAttribute('cy')) - 2,
      });
      expect(tooltip()?.innerHTML).toBe(onFocus);
      expect(query('.nt-chart-cursor')).toHaveAttribute('x1', point.getAttribute('cx'));
      fireEvent.pointerLeave(layer);
      expect(tooltip()).toBeNull();
    });

    /** Moves the pointer over a point: jsdom lays nothing out, so client coordinates are the drawing's. */
    const hover = (point: string, dy = 0) => {
      const circle = query(`[data-point="${point}"]`);
      fireEvent.pointerMove(query('.nt-chart-interaction'), {
        clientX: Number(circle.getAttribute('cx')),
        clientY: Number(circle.getAttribute('cy')) + dy,
      });
    };

    it('hides a tooltip opened by hover on Escape, until the pointer moves to another point (WCAG 1.4.13)', async () => {
      const user = userEvent.setup();
      render(<Chart />);
      hover('1-2');
      expect(query('.nt-chart-tooltip-title')).toHaveTextContent('March 2026');
      // Focus is on the page, not on a point.
      expect(document.activeElement).toBe(document.body);
      // A dismissable layer, which never takes the pointer from the plot.
      expect(tooltip()).toHaveStyle({ pointerEvents: 'none' });
      await user.keyboard('{Escape}');
      expect(tooltip()).toBeNull();
      // A move that stays on the same point does not bring it back.
      hover('1-2', 1);
      expect(tooltip()).toBeNull();
      hover('1-3');
      expect(query('.nt-chart-tooltip-title')).toHaveTextContent('April 2026');
    });

    it('lets Escape through when no tooltip is open', async () => {
      const user = userEvent.setup();
      const prevented: boolean[] = [];
      const onKeyDown = (event: KeyboardEvent) => prevented.push(event.defaultPrevented);
      // On the window: it runs after every listener on the document.
      window.addEventListener('keydown', onKeyDown);
      render(<Chart />);
      hover('1-2');
      await user.keyboard('{Escape}');
      await user.keyboard('{Escape}');
      window.removeEventListener('keydown', onKeyDown);
      expect(prevented).toEqual([true, false]);
    });

    it('takes Escape before a dialog around the chart: the dialog stays open', async () => {
      const user = userEvent.setup();
      render(
        <Dialog defaultOpen>
          <DialogContent>
            <DialogTitle>Report</DialogTitle>
            <Chart />
          </DialogContent>
        </Dialog>,
      );
      hover('1-2');
      expect(tooltip()).not.toBeNull();
      await user.keyboard('{Escape}');
      expect(tooltip()).toBeNull();
      expect(screen.getByRole('dialog', { name: 'Report' })).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog', { name: 'Report' })).toBeNull();
    });

    it('follows the keyboard while the pointer rests on the plot, and the pointer again once it moves', async () => {
      const user = userEvent.setup();
      render(<Chart />);
      hover('0-0');
      act(() => query<SVGElement>('[data-point="0-2"]').focus());
      await user.keyboard('{ArrowRight}');
      expect(document.activeElement).toHaveAttribute('data-point', '0-3');
      expect(query('.nt-chart-tooltip-title')).toHaveTextContent('April 2026');
      expect(query('.nt-chart-cursor')).toHaveAttribute('x1', query('[data-point="0-3"]').getAttribute('cx'));
      hover('1-1');
      expect(query('.nt-chart-tooltip-title')).toHaveTextContent('February 2026');
      expect(query('.nt-chart-tooltip-row[data-active]')).toHaveTextContent('Costs');
    });

    it('follows the arrow keys after a click on a point', async () => {
      const user = userEvent.setup();
      render(<Chart />);
      const point = query('[data-point="0-1"]');
      const coords = { clientX: Number(point.getAttribute('cx')), clientY: Number(point.getAttribute('cy')) };
      await user.pointer([
        { target: point, coords },
        { keys: '[MouseLeft]', target: point, coords },
      ]);
      expect(document.activeElement).toHaveAttribute('data-point', '0-1');
      expect(query('.nt-chart-tooltip-title')).toHaveTextContent('February 2026');
      await user.keyboard('{ArrowRight}{ArrowDown}');
      expect(document.activeElement).toHaveAttribute('data-point', '1-2');
      expect(query('.nt-chart-tooltip-title')).toHaveTextContent('March 2026');
      expect(query('.nt-chart-tooltip-row[data-active]')).toHaveTextContent('Costs');
    });

    it('takes the series nearest the pointer on hover', () => {
      render(<Chart />);
      const revenue = query('[data-point="0-3"]');
      fireEvent.pointerMove(query('.nt-chart-interaction'), {
        clientX: Number(revenue.getAttribute('cx')),
        clientY: Number(revenue.getAttribute('cy')) + 4,
      });
      expect(query('.nt-chart-tooltip-row[data-active]')).toHaveTextContent('Revenue');
      expect(all('.nt-chart-active-point')).toHaveLength(2);
    });
  });

  describe('data table', () => {
    it('is a closed "Show data" disclosure that renders a real table', async () => {
      const user = userEvent.setup();
      render(<Chart format={{ value: { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 } }} />);
      const toggle = screen.getByRole('button', { name: 'Show data' });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('table')).toBeNull();
      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const table = screen.getByRole('table', { name: 'Revenue and costs' });
      expect(toggle).toHaveAttribute('aria-controls', table.parentElement?.id);
      expect(
        within(table)
          .getAllByRole('columnheader')
          .map((cell) => cell.textContent),
      ).toEqual(['month', 'Revenue', 'Costs']);
      expect(
        within(table)
          .getAllByRole('rowheader')
          .map((cell) => cell.textContent),
      ).toEqual(['January 2026', 'February 2026', 'March 2026', 'April 2026']);
      expect(
        within(table)
          .getAllByRole('cell')
          .map((cell) => cell.textContent),
      ).toEqual(['€1,200', '€800', '€1,500', '€900', '€1,100', '€950', '€1,800', '€1,000']);
      await user.click(toggle);
      expect(screen.queryByRole('table')).toBeNull();
    });

    it('takes its words from labels, and leaves a gap empty', async () => {
      const user = userEvent.setup();
      const gappy = rows.map((row, index) => ({ ...row, revenue: index === 1 ? null : row.revenue }));
      render(<Chart data={gappy} labels={{ showData: 'Données', x: 'Mois' }} />);
      await user.click(screen.getByRole('button', { name: 'Données' }));
      const table = screen.getByRole('table');
      expect(within(table).getAllByRole('columnheader')[0]).toHaveTextContent('Mois');
      expect(within(table).getAllByRole('row')[2]?.textContent).toBe('February 2026900');
    });
  });

  describe('interaction styles', () => {
    const rule = (selector: string): string => {
      const start = interactionCss.indexOf(`${selector} {`);
      if (start < 0) throw new Error(`no rule for ${selector}`);
      return interactionCss.slice(start, interactionCss.indexOf('}', start));
    };

    it('dims a series toggled off to 30 %', () => {
      expect(rule('.nt-chart-series[data-hidden]')).toContain('opacity: 0.3');
    });

    it("rings the focused point with ui's focus tokens", () => {
      expect(rule('.nt-chart-point:focus-visible')).toMatch(
        /stroke: var\(--nt-focus-ring-color\);\s*stroke-width: var\(--nt-focus-ring-width\);/,
      );
    });

    it('sets tooltip values in tabular numbers, right-aligned, and exits in 50 ms from the motion tokens', () => {
      expect(rule('.nt-chart-tooltip-value')).toMatch(/tabular-nums[\s\S]*text-align: end/);
      // --nt-duration-normal is 160ms by default: 160 × 0.3125 = 50.
      expect(rule('.nt-chart-tooltip')).toContain(
        '--nt-chart-tooltip-exit-duration: calc(var(--nt-duration-normal) * 0.3125)',
      );
      expect(rule(".nt-chart-tooltip[data-state='closed']")).toContain('var(--nt-chart-tooltip-exit-duration)');
    });
  });
});
