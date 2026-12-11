import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

import { DEFAULT_WIDTH } from '../../cartesian/use-width.ts';
import { AreaChart } from './area-chart.tsx';
import type { AreaChartProps } from './area-chart.tsx';

const css = readFileSync(join(import.meta.dirname, 'area-chart.css'), 'utf8');
const charts = readFileSync(join(import.meta.dirname, '..', '..', 'charts.css'), 'utf8');

interface Row {
  month: Date;
  revenue: number | null;
  costs: number;
  tax: number;
}

// Running totals, stacked: 2,000 · 2,400 · 2,050 · 2,800 for revenue and costs; tax on top.
const rows: Row[] = [
  { month: new Date('2026-01-01'), revenue: 1200, costs: 800, tax: 100 },
  { month: new Date('2026-02-01'), revenue: 1500, costs: 900, tax: 100 },
  { month: new Date('2026-03-01'), revenue: 1100, costs: 950, tax: 200 },
  { month: new Date('2026-04-01'), revenue: 1800, costs: 1000, tax: 200 },
];

const series: AreaChartProps<Row>['series'] = [
  { key: 'revenue', label: 'Revenue' },
  { key: 'costs', label: 'Costs' },
];

function Chart(props: Partial<AreaChartProps<Row>>) {
  return <AreaChart title="Revenue and costs" data={rows} x="month" series={series} {...props} />;
}

const query = <T extends Element>(selector: string, root: ParentNode = document): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`nothing matches ${selector}`);
  return element;
};
const chart = (): HTMLElement => screen.getByRole('group', { name: 'Revenue and costs' });
const all = (selector: string, root: ParentNode = document): Element[] => [...root.querySelectorAll(selector)];
const focused = () => document.activeElement;
const marks = () => all('.nt-chart-marks > .nt-chart-series');
/** The marks of the series at this position. */
const marksOf = (index: number): Element => {
  const group = marks()[index];
  if (!group) throw new Error(`no series ${index}`);
  return group;
};
/** The y position of a y tick label, by its text. */
const tickY = (label: string): number => {
  const tick = all('.nt-chart-axis[data-axis="y"] .nt-chart-tick').find((element) => element.textContent === label);
  if (!tick) throw new Error(`no y tick ${label}`);
  return Number(tick.getAttribute('y'));
};
/** The y position of a focusable point. */
const cy = (selector: string): number => Number(query(selector).getAttribute('cy'));
/** The y of the first point of a path: `M<x>,<y>…`. */
const startY = (path: Element): number => Number(/^M[\d.-]+,([\d.-]+)/.exec(path.getAttribute('d') ?? '')?.[1]);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AreaChart', () => {
  describe('name and frame', () => {
    it('is a group labelled by its title and described by its description, on the cartesian frame', () => {
      render(<Chart description="First quarter" />);
      expect(chart()).toHaveAccessibleDescription('First quarter');
      expect(chart()).toHaveClass('nt-chart', 'nt-area-chart');
      expect(query('svg.nt-chart-svg')).toHaveAttribute('role', 'none');
      expect(query('.nt-chart-marks')).toHaveAttribute('aria-hidden', 'true');
      expect(all('.nt-chart-grid-line').length).toBeGreaterThan(1);
    });

    it('renders on the server at the default width, and hydrates without a mismatch', () => {
      const element = <Chart stacked />;
      const html = renderToString(element);
      expect(html).toContain(`width="${DEFAULT_WIDTH}" height="240"`);
      const container = document.createElement('div');
      container.innerHTML = html;
      document.body.append(container);
      const errors: unknown[] = [];
      let root: Root | undefined;
      act(() => {
        root = hydrateRoot(container, element, { onRecoverableError: (error) => errors.push(error) });
      });
      expect(errors).toEqual([]);
      act(() => root?.unmount());
      container.remove();
    });

    it('draws only the frame without values, and passes native props', () => {
      const empty = rows.map((row) => ({ ...row, revenue: null, costs: Number.NaN }));
      render(<Chart data={empty} className="mine" data-testid="area" />);
      expect(chart()).toHaveAttribute('data-empty', '');
      expect(chart()).toHaveClass('mine');
      expect(screen.getByTestId('area')).toBe(chart());
      expect(screen.queryByRole('group', { name: 'Data points' })).toBeNull();
    });
  });

  describe('fill', () => {
    it('fills each area with a vertical gradient of its own, declared in its series, under its edge', () => {
      render(<Chart />);
      for (const [index, group] of marks().entries()) {
        expect(group).toHaveAttribute('data-series', String(index + 1));
        const gradient = query('linearGradient.nt-area-chart-gradient', group);
        expect(gradient).toHaveAttribute('x1', '0');
        expect(gradient).toHaveAttribute('y1', '0');
        expect(gradient).toHaveAttribute('x2', '0');
        expect(gradient).toHaveAttribute('y2', '1');
        expect(all('stop', gradient).map((stop) => stop.getAttribute('data-stop'))).toEqual(['start', 'end']);
        expect(query('.nt-area-chart-fill', group)).toHaveAttribute('fill', `url(#${gradient.id})`);
        expect(query('.nt-chart-line', group).getAttribute('d')).toMatch(/^M/);
      }
    });

    it('fades from the series colour at 10 % at the top to nothing at the bottom', () => {
      expect(css).toMatch(/\.nt-area-chart-stop \{\s*stop-color: currentColor;\s*stop-opacity: 0;/);
      expect(css).toMatch(/\.nt-area-chart-stop\[data-stop='start'\] \{\s*stop-opacity: 0\.1;/);
      expect(charts).toContain("@import './charts/area-chart/area-chart.css';");
    });

    it('gives every gradient and pattern an id unique in the document, also across charts', () => {
      render(
        <>
          <Chart />
          <AreaChart title="Other" data={rows} x="month" series={series} />
        </>,
      );
      const ids = all('linearGradient, pattern').map((element) => element.id);
      expect(ids).toHaveLength(6);
      expect(new Set(ids).size).toBe(6);
    });
  });

  describe('patterns', () => {
    const fills = () => marks().map((group) => group.getAttribute('data-fill'));

    it('gives each series its own fill pattern by default when there is more than one', () => {
      render(<Chart series={[...series, { key: 'tax', label: 'Tax' }]} />);
      expect(fills()).toEqual(['solid', 'diagonal', 'dots']);
      expect(chart()).toHaveAttribute('data-patterns', '');
      const [solid, diagonal] = marks();
      // Solid needs no pattern: the fade alone.
      expect(solid?.querySelector('pattern, .nt-area-chart-pattern')).toBeNull();
      const pattern = query('pattern.nt-chart-fill', diagonal);
      expect(pattern).toHaveAttribute('data-fill', 'diagonal');
      expect(query('.nt-area-chart-pattern', diagonal)).toHaveAttribute('fill', `url(#${pattern.id})`);
    });

    it('leaves a single series plain by default, patterns it with "always", and none with "never"', () => {
      const { rerender } = render(<Chart series={[series[1]!]} />);
      expect(fills()).toEqual(['solid']);
      expect(chart()).not.toHaveAttribute('data-patterns');
      rerender(<Chart series={[series[1]!]} patterns="always" />);
      expect(chart()).toHaveAttribute('data-patterns', '');
      rerender(<Chart patterns="never" />);
      expect(fills()).toEqual(['solid', 'solid']);
      expect(all('pattern')).toHaveLength(0);
    });

    it('draws the pattern in the series colour over the fade, at full strength under forced colours', () => {
      expect(css).toMatch(/\.nt-area-chart \.nt-chart-fill-base \{\s*fill: none;/);
      expect(css).toMatch(/\.nt-area-chart \.nt-chart-fill-mark \{\s*stroke: currentColor;/);
      const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
      expect(forced).toMatch(/\.nt-area-chart \.nt-chart-fill-mark \{\s*stroke: currentColor;\s*stroke-opacity: 1;/);
    });

    it('shows the fill and the edge in the legend swatch', () => {
      render(<Chart />);
      const swatch = query('.nt-chart-swatch', screen.getByRole('button', { name: 'Costs' }));
      expect(query('.nt-chart-series', swatch)).toHaveAttribute('data-fill', 'diagonal');
      const pattern = query('.nt-chart-marks > .nt-chart-series[data-fill="diagonal"] pattern');
      expect(query('.nt-area-chart-pattern', swatch)).toHaveAttribute('fill', `url(#${pattern.id})`);
      expect(query('.nt-chart-line', swatch)).toBeInTheDocument();
    });
  });

  describe('overlapping', () => {
    it('draws every area from zero to its own value', () => {
      render(<Chart />);
      const [revenue, costs] = [marksOf(0), marksOf(1)];
      expect(startY(query('.nt-chart-line', revenue))).toBeCloseTo(
        tickY('1,000') - (tickY('1,000') - tickY('1,500')) * 0.4,
      );
      expect(cy('[data-point="1-0"]')).toBeCloseTo(startY(query('.nt-chart-line', costs)));
      expect(chart()).not.toHaveAttribute('data-stacked');
    });

    it('moves between series in series order with Up and Down, as a line chart does', async () => {
      const user = userEvent.setup();
      render(<Chart />);
      act(() => query<SVGElement>('[data-point="0-1"]').focus());
      await user.keyboard('{ArrowDown}');
      expect(focused()).toHaveAttribute('data-point', '1-1');
      await user.keyboard('{ArrowUp}');
      expect(focused()).toHaveAttribute('data-point', '0-1');
    });
  });

  describe('stacked', () => {
    it('stacks each series on the ones before it: the top edge is the running total', () => {
      render(<Chart stacked />);
      expect(chart()).toHaveAttribute('data-stacked', '');
      const [revenue, costs] = [marksOf(0), marksOf(1)];
      // January: revenue 1,200, then costs 800 on top of it, so the top edge is at 2,000.
      expect(startY(query('.nt-chart-line', costs))).toBeCloseTo(tickY('2,000'));
      expect(cy('[data-point="1-0"]')).toBeCloseTo(tickY('2,000'));
      // The lower area's edge is the upper one's base: the area path comes back along it, from its end to its start.
      const lowerEdge = query('.nt-chart-line', revenue).getAttribute('d') ?? '';
      const [first, last] = [/^M([\d.]+,[\d.]+)/.exec(lowerEdge)?.[1], /([\d.]+,[\d.]+)$/.exec(lowerEdge)?.[1]];
      const fill = query('.nt-area-chart-fill', costs).getAttribute('d') ?? '';
      expect(fill).toContain(`L${last}C`);
      expect(fill.endsWith(`${first}Z`)).toBe(true);
    });

    it('scales the y axis to the totals', () => {
      render(<Chart stacked />);
      expect(tickY('3,000')).toBeLessThan(tickY('2,000'));
      render(<AreaChart title="Side by side" data={rows} x="month" series={series} />);
      const sideBySide = within(screen.getByRole('group', { name: 'Side by side' }));
      expect(sideBySide.queryByText('3,000')).toBeNull();
    });

    it("names each point with every series' own value, not the running total", () => {
      render(<Chart stacked format={{ value: { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 } }} />);
      expect(query('[data-point="1-0"]')).toHaveAccessibleName('January 2026: Revenue €1,200; Costs €800');
      expect(query('[data-point="0-3"]')).toHaveAccessibleName('April 2026: Revenue €1,800; Costs €1,000');
    });

    it('shows own values in the tooltip too', () => {
      render(<Chart stacked />);
      act(() => query<SVGElement>('[data-point="1-1"]').focus());
      expect(all('.nt-chart-tooltip-row').map((row) => row.textContent)).toEqual(['Revenue1,500', 'Costs900']);
    });

    it('moves up and down the stack with Up and Down: the first series is at the bottom', async () => {
      const user = userEvent.setup();
      render(<Chart stacked series={[...series, { key: 'tax', label: 'Tax' }]} />);
      act(() => query<SVGElement>('[data-point="0-2"]').focus());
      await user.keyboard('{ArrowUp}');
      expect(focused()).toHaveAttribute('data-point', '1-2');
      expect(focused()).toHaveAccessibleName('March 2026: Revenue 1,100; Costs 950; Tax 200');
      await user.keyboard('{ArrowUp}');
      expect(focused()).toHaveAttribute('data-point', '2-2');
      await user.keyboard('{ArrowUp}');
      expect(focused()).toHaveAttribute('data-point', '2-2');
      await user.keyboard('{ArrowDown}{ArrowDown}');
      expect(focused()).toHaveAttribute('data-point', '0-2');
      await user.keyboard('{ArrowDown}');
      expect(focused()).toHaveAttribute('data-point', '0-2');
    });

    it('describes each point by its series, so a move up or down the stack is heard', async () => {
      const user = userEvent.setup();
      render(<Chart stacked />);
      expect(query('[data-point="0-2"]')).toHaveAccessibleDescription('Revenue');
      expect(query('[data-point="1-2"]')).toHaveAccessibleDescription('Costs');
      act(() => query<SVGElement>('[data-point="0-2"]').focus());
      await user.keyboard('{ArrowUp}');
      expect(focused()).toHaveAccessibleDescription('Costs');
    });

    it('hides a tooltip opened by hover on Escape, wherever the focus is (WCAG 1.4.13)', async () => {
      const user = userEvent.setup();
      render(<Chart stacked />);
      // jsdom lays nothing out: client coordinates are the drawing's.
      const point = query('[data-point="1-2"]');
      fireEvent.pointerMove(query('.nt-chart-interaction'), {
        clientX: Number(point.getAttribute('cx')),
        clientY: Number(point.getAttribute('cy')),
      });
      expect(query('.nt-chart-tooltip-title')).toHaveTextContent('March 2026');
      expect(document.activeElement).toBe(document.body);
      await user.keyboard('{Escape}');
      expect(document.querySelector('.nt-chart-tooltip')).toBeNull();
    });

    it('keeps a hidden series in the stack, so the others do not move, and skips it', async () => {
      const user = userEvent.setup();
      render(<Chart stacked series={[...series, { key: 'tax', label: 'Tax' }]} />);
      const before = query('[data-point="2-0"]').getAttribute('cy');
      await user.click(screen.getByRole('button', { name: 'Costs' }));
      expect(marks()[1]).toHaveAttribute('data-hidden', '');
      expect(query('[data-point="2-0"]')).toHaveAttribute('cy', before);
      expect(query('[data-point="2-0"]')).toHaveAccessibleName('January 2026: Revenue 1,200; Tax 100');
      act(() => query<SVGElement>('[data-point="0-0"]').focus());
      await user.keyboard('{ArrowUp}');
      expect(focused()).toHaveAttribute('data-point', '2-0');
    });

    it('counts a gap as zero for the series above, and leaves the gap out of the names', () => {
      const gappy = rows.map((row, index) => ({ ...row, revenue: index === 1 ? null : row.revenue }));
      render(<Chart stacked data={gappy} />);
      expect(document.querySelector('[data-point="0-1"]')).toBeNull();
      expect(query('[data-point="1-1"]')).toHaveAccessibleName('February 2026: Costs 900');
      expect(cy('[data-point="1-1"]')).toBeCloseTo(tickY('500') - (tickY('500') - tickY('1,000')) * 0.8);
      // The gap breaks the lower area in two.
      expect(query('.nt-chart-line', marksOf(0)).getAttribute('d')?.match(/M/g)).toHaveLength(2);
    });
  });

  describe('data table', () => {
    it("holds each series' own value when stacked, formatted like the chart", async () => {
      const user = userEvent.setup();
      const gappy = rows.map((row, index) => ({ ...row, revenue: index === 1 ? null : row.revenue }));
      render(
        <Chart
          stacked
          data={gappy}
          format={{ value: { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 } }}
          labels={{ x: 'Month' }}
        />,
      );
      await user.click(screen.getByRole('button', { name: 'Show data' }));
      const table = screen.getByRole('table', { name: 'Revenue and costs' });
      expect(
        within(table)
          .getAllByRole('columnheader')
          .map((cell) => cell.textContent),
      ).toEqual(['Month', 'Revenue', 'Costs']);
      expect(
        within(table)
          .getAllByRole('rowheader')
          .map((cell) => cell.textContent),
      ).toEqual(['January 2026', 'February 2026', 'March 2026', 'April 2026']);
      expect(
        within(table)
          .getAllByRole('cell')
          .map((cell) => cell.textContent),
      ).toEqual(['€1,200', '€800', '', '€900', '€1,100', '€950', '€1,800', '€1,000']);
    });
  });
});
