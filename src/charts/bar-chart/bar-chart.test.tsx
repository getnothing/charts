import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

import { DEFAULT_WIDTH } from '../../cartesian/use-width.ts';
import { BarChart } from './bar-chart.tsx';
import type { BarChartProps } from './bar-chart.tsx';

const css = readFileSync(join(import.meta.dirname, 'bar-chart.css'), 'utf8');

interface Row {
  quarter: string;
  web: number | null;
  mobile: number;
  store: number;
}

const rows: Row[] = [
  { quarter: 'Q1', web: 1200, mobile: 800, store: 100 },
  { quarter: 'Q2', web: 1500, mobile: 900, store: 100 },
  { quarter: 'Q3', web: 1100, mobile: 950, store: 200 },
];
/** Web loses money in Q2, the store in every quarter. */
const signed: Row[] = [
  { quarter: 'Q1', web: 300, mobile: 200, store: -100 },
  { quarter: 'Q2', web: -200, mobile: 100, store: -100 },
];

const series: BarChartProps<Row>['series'] = [
  { key: 'web', label: 'Web' },
  { key: 'mobile', label: 'Mobile' },
];
const three: BarChartProps<Row>['series'] = [...series, { key: 'store', label: 'Store' }];

function Chart(props: Partial<BarChartProps<Row>>) {
  return <BarChart title="Orders" data={rows} x="quarter" series={series} {...props} />;
}

const query = <T extends Element>(selector: string, root: ParentNode = document): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`nothing matches ${selector}`);
  return element;
};
const all = (selector: string, root: ParentNode = document): Element[] => [...root.querySelectorAll(selector)];
const chart = (): HTMLElement => screen.getByRole('group', { name: 'Orders' });
const focused = () => document.activeElement;
const point = (cell: string) => query<SVGElement>(`[data-point="${cell}"]`);
const marks = () => all('.nt-chart-marks > .nt-chart-series');

interface Bar {
  left: number;
  top: number;
  right: number;
  bottom: number;
  end: string | null;
}
/** How far a bar's own coordinates are moved along x. */
const shift = (element: Element): number =>
  Number(/^translate\(([\d.]+)\)$/.exec(element.getAttribute('transform') ?? '')?.[1] ?? 0);
/** The bars of the series at this position, in category order. */
const bars = (index: number): Bar[] =>
  all('.nt-bar-chart-bar', marks()[index]).map((element) => {
    const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((name) => Number(element.getAttribute(name)));
    const left = x! + shift(element);
    return { left, top: y!, right: left + width!, bottom: y! + height!, end: element.getAttribute('data-end') };
  });
const bar = (index: number, at: number): Bar => {
  const found = bars(index)[at];
  if (!found) throw new Error(`no bar ${index}-${at}`);
  return found;
};
/** The position of a tick label along its axis, by its text. */
const tick = (axis: 'x' | 'y', label: string): number => {
  const found = all(`.nt-chart-axis[data-axis="${axis}"] .nt-chart-tick`).find(
    ({ textContent }) => textContent === label,
  );
  if (!found) throw new Error(`no ${axis} tick ${label}`);
  return Number(found.getAttribute(axis));
};
const press = async (from: string, keys: string) => {
  const user = userEvent.setup();
  act(() => point(from).focus());
  await user.keyboard(keys);
  return focused()?.getAttribute('data-point');
};

describe('BarChart', () => {
  describe('name and frame', () => {
    it('is a group labelled by its title and described by its description, on the cartesian frame', () => {
      render(<Chart description="By channel" />);
      expect(chart()).toHaveAccessibleDescription('By channel');
      expect(chart()).toHaveClass('nt-chart', 'nt-bar-chart');
      expect(chart()).toHaveAttribute('data-orientation', 'vertical');
      expect(query('.nt-chart-marks')).toHaveAttribute('aria-hidden', 'true');
    });

    it.each(['vertical', 'horizontal'] as const)(
      'renders on the server at the default width, and hydrates without a mismatch (%s)',
      (orientation) => {
        const element = <Chart stacked orientation={orientation} />;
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
      },
    );

    it('draws only the frame without values, and passes native props', () => {
      const empty = rows.map((row) => ({ ...row, web: null, mobile: Number.NaN }));
      render(<Chart data={empty} className="mine" data-testid="bars" />);
      expect(chart()).toHaveAttribute('data-empty', '');
      expect(chart()).toHaveClass('mine');
      expect(screen.getByTestId('bars')).toBe(chart());
      expect(all('.nt-bar-chart-bar')).toHaveLength(0);
      expect(screen.queryByRole('group', { name: 'Data points' })).toBeNull();
    });
  });

  describe('grouped', () => {
    it('draws the bars of a category side by side, each from zero to its value', () => {
      render(<Chart />);
      expect(chart()).not.toHaveAttribute('data-stacked');
      expect(bar(0, 0).right).toBeLessThan(bar(1, 0).left);
      expect(bar(1, 0).right).toBeLessThan(bar(0, 1).left);
      expect(bar(0, 0).bottom).toBeCloseTo(tick('y', '0'), 1);
      expect(bar(1, 0).bottom).toBeCloseTo(tick('y', '0'), 1);
      expect(bar(0, 1).top).toBeCloseTo(tick('y', '1,500'), 1);
    });

    it('leaves a gap empty, and the other bars in place', () => {
      const { rerender } = render(<Chart />);
      const before = bar(1, 1);
      rerender(<Chart data={rows.map((row, at) => (at === 1 ? { ...row, web: null } : row))} />);
      expect(bars(0)).toHaveLength(2);
      expect(bar(1, 1).left).toBe(before.left);
      expect(point('1-1')).toHaveAccessibleName('Q2: Mobile 900');
    });

    it('dims a series toggled off and keeps its place, so the others do not move', async () => {
      render(<Chart />);
      const before = bars(1);
      await userEvent.setup().click(screen.getByRole('button', { name: 'Web' }));
      expect(marks()[0]).toHaveAttribute('data-hidden', '');
      expect(bars(1)).toEqual(before);
      expect(point('1-0')).toHaveAccessibleName('Q1: Mobile 800');
    });
  });

  describe('stacked', () => {
    it('stacks the bars of a category on each other, up to their total', () => {
      render(<Chart stacked />);
      expect(chart()).toHaveAttribute('data-stacked', '');
      expect(bar(1, 0).left).toBe(bar(0, 0).left);
      expect(bar(1, 0).right).toBe(bar(0, 0).right);
      expect(bar(0, 0).bottom).toBeCloseTo(tick('y', '0'), 1);
      expect(bar(1, 0).top).toBeCloseTo(tick('y', '2,000'), 1);
      // A little of the page shows between the two.
      expect(bar(0, 0).top - bar(1, 0).bottom).toBeCloseTo(2, 1);
    });

    it('gives names, the tooltip and the table the own value of each series, not the running total', async () => {
      render(<Chart stacked />);
      expect(point('1-0')).toHaveAccessibleName('Q1: Web 1,200; Mobile 800');
      expect(point('1-0')).toHaveAccessibleDescription('Mobile');
      act(() => point('1-1').focus());
      expect(all('.nt-chart-tooltip-row').map((row) => row.textContent)).toEqual(['Web1,500', 'Mobile900']);
      await userEvent.setup().click(screen.getByRole('button', { name: 'Show data' }));
      const table = within(screen.getByRole('table', { name: 'Orders' }));
      expect(table.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['Q1', 'Q2', 'Q3']);
      expect(table.getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
        '1,200',
        '800',
        '1,500',
        '900',
        '1,100',
        '950',
      ]);
    });

    it('keeps a hidden series in the stack, so the others do not move', async () => {
      render(<Chart stacked series={three} />);
      const before = bars(2);
      await userEvent.setup().click(screen.getByRole('button', { name: 'Mobile' }));
      expect(bars(2)).toEqual(before);
    });
  });

  describe('horizontal', () => {
    it('puts the categories down the plot and grows the bars to the right', () => {
      render(<Chart orientation="horizontal" />);
      expect(chart()).toHaveAttribute('data-orientation', 'horizontal');
      expect(tick('y', 'Q1')).toBeLessThan(tick('y', 'Q2'));
      expect(bar(0, 0).bottom).toBeLessThan(bar(1, 0).top);
      expect(bar(0, 0).left).toBeCloseTo(bar(1, 0).left);
      const unit = (tick('x', '1,000') - tick('x', '0')) / 1000;
      expect(bar(0, 1).right).toBeCloseTo(tick('x', '0') + 1500 * unit, 1);
      // The grid follows the values: vertical lines.
      for (const line of all('.nt-chart-grid-line')) expect(line.getAttribute('x1')).toBe(line.getAttribute('x2'));
    });

    it('stacks from left to right', () => {
      render(<Chart orientation="horizontal" stacked />);
      expect(bar(1, 0).left - bar(0, 0).right).toBeCloseTo(2, 1);
      expect(bar(1, 0).top).toBe(bar(0, 0).top);
      expect(bar(1, 0).right).toBeCloseTo(tick('x', '2,000'), 1);
    });
  });

  describe('negative values', () => {
    it('grow from zero the other way, with a line at zero', () => {
      render(<Chart data={signed} />);
      const zero = tick('y', '0');
      expect(bar(0, 0).bottom).toBeCloseTo(zero, 1);
      expect(bar(0, 1).top).toBeCloseTo(zero, 1);
      expect(bar(0, 1).bottom).toBeCloseTo(tick('y', '-200'), 1);
      const baseline = query('.nt-bar-chart-baseline');
      expect(baseline.getAttribute('y1')).toBe(baseline.getAttribute('y2'));
      expect(Math.abs(Number(baseline.getAttribute('y1')) - zero)).toBeLessThanOrEqual(1);
    });

    it('have no line at zero when nothing is negative: the frame has no axis lines', () => {
      render(<Chart />);
      expect(all('.nt-bar-chart-baseline')).toHaveLength(0);
    });

    it('stack down from zero, apart from the positive ones', () => {
      render(<Chart data={signed} series={three} stacked />);
      const zero = tick('y', '0');
      // Q1: 300 and 200 go up, -100 goes down. Q2: 100 goes up, -200 then -100 go down.
      expect(bar(1, 0).top).toBeCloseTo(tick('y', '400') - (tick('y', '200') - tick('y', '400')) / 2, 1);
      expect(bar(2, 0).top).toBeCloseTo(zero, 1);
      expect(bar(1, 1).bottom).toBeCloseTo(zero, 1);
      expect(bar(0, 1).top).toBeCloseTo(zero, 1);
      expect(bar(2, 1).top - bar(0, 1).bottom).toBeCloseTo(2, 1);
    });

    it('grow to the left when the bars are horizontal', () => {
      render(<Chart data={signed} orientation="horizontal" />);
      const zero = tick('x', '0');
      expect(bar(0, 0).left).toBeCloseTo(zero, 1);
      expect(bar(0, 1).right).toBeCloseTo(zero, 1);
      const baseline = query('.nt-bar-chart-baseline');
      expect(baseline.getAttribute('x1')).toBe(baseline.getAttribute('x2'));
    });
  });

  describe('radius', () => {
    const ends = (index: number) => bars(index).map(({ end }) => end);

    it('rounds the end of each grouped bar, on the side it grows to', () => {
      const { rerender } = render(<Chart data={signed} />);
      expect(ends(0)).toEqual(['top', 'bottom']);
      rerender(<Chart data={signed} orientation="horizontal" />);
      expect(ends(0)).toEqual(['right', 'left']);
    });

    it('rounds only the outer end of a stack, on each side of zero', () => {
      render(<Chart data={signed} series={three} stacked />);
      expect([ends(0), ends(1), ends(2)]).toEqual([
        [null, null],
        ['top', 'top'],
        ['bottom', 'bottom'],
      ]);
    });

    it('takes the radius from --nt-chart-bar-radius, square at the base', () => {
      const radius = 'var(--nt-chart-bar-radius)';
      for (const [end, corners] of [
        ['top', `${radius} ${radius} 0 0`],
        ['right', `0 ${radius} ${radius} 0`],
        ['bottom', `0 0 ${radius} ${radius}`],
        ['left', `${radius} 0 0 ${radius}`],
      ])
        expect(css).toContain(`.nt-bar-chart-bar[data-end='${end}'] {\n    clip-path: inset(0 round ${corners});`);
    });
  });

  describe('patterns', () => {
    const fills = () => marks().map((group) => group.getAttribute('data-fill'));

    it('fills each series with its own pattern when there is more than one, in the plot and in the legend', () => {
      render(<Chart series={three} />);
      expect(fills()).toEqual(['solid', 'diagonal', 'dots']);
      expect(chart()).toHaveAttribute('data-patterns', '');
      const pattern = query('pattern.nt-chart-fill[data-fill="diagonal"]', marks()[1]);
      const fill = `url(#${pattern.id})`;
      for (const element of all('.nt-bar-chart-bar', marks()[1])) expect(element).toHaveAttribute('fill', fill);
      expect(query('.nt-chart-swatch rect', screen.getByRole('button', { name: 'Mobile' }))).toHaveAttribute(
        'fill',
        fill,
      );
      expect(query('.nt-bar-chart-bar', marks()[0])).toHaveAttribute('fill', 'currentColor');
      expect(query('pattern', marks()[2]).id).not.toBe(pattern.id);
    });

    it('centres the tile on each upright bar, so a narrow one always shows the marks', () => {
      render(<Chart series={three} />);
      for (const element of all('.nt-bar-chart-bar', marks()[2])) {
        const [x, width] = ['x', 'width'].map((name) => Number(element.getAttribute(name)));
        // Tiles are 8px wide, from the bar's own origin: their middle, where the vertical lines are, is at 4.
        expect((x! + width! / 2) % 8).toBeCloseTo(4, 1);
        expect(shift(element)).toBeGreaterThan(0);
      }
    });

    it('leaves a single series solid by default, patterns none with "never", and one with "always"', () => {
      const { rerender } = render(<Chart series={[series[0]!]} />);
      expect(chart()).not.toHaveAttribute('data-patterns');
      expect(screen.queryByRole('list', { name: 'Legend' })).toBeNull();
      rerender(<Chart series={[series[0]!]} patterns="always" />);
      expect(chart()).toHaveAttribute('data-patterns', '');
      rerender(<Chart patterns="never" />);
      expect(fills()).toEqual(['solid', 'solid']);
      expect(all('pattern')).toHaveLength(0);
    });
  });

  describe('keyboard', () => {
    it('vertical: Left and Right move along the categories, Up and Down between series', async () => {
      render(<Chart />);
      expect(await press('0-0', '{ArrowRight}')).toBe('0-1');
      expect(await press('0-1', '{ArrowLeft}')).toBe('0-0');
      expect(await press('0-0', '{ArrowDown}')).toBe('1-0');
      expect(await press('1-0', '{ArrowUp}')).toBe('0-0');
      expect(await press('0-1', '{End}')).toBe('0-2');
      expect(await press('0-1', '{Home}')).toBe('0-0');
    });

    it('horizontal: Up and Down move along the categories, Left and Right between series', async () => {
      render(<Chart orientation="horizontal" />);
      expect(await press('0-0', '{ArrowDown}')).toBe('0-1');
      expect(await press('0-1', '{ArrowUp}')).toBe('0-0');
      expect(await press('0-0', '{ArrowRight}')).toBe('1-0');
      expect(await press('1-0', '{ArrowLeft}')).toBe('0-0');
      expect(await press('0-1', '{End}')).toBe('0-2');
      expect(await press('0-1', '{Home}')).toBe('0-0');
    });

    it('stacked: Up and Down follow the drawing, through zero to the negative bars', async () => {
      render(<Chart data={signed} series={three} stacked />);
      expect(await press('0-0', '{ArrowUp}')).toBe('1-0');
      expect(await press('0-0', '{ArrowDown}')).toBe('2-0');
      expect(await press('2-0', '{ArrowDown}')).toBe('2-0');
    });

    it('stacked and horizontal: Left and Right follow the drawing', async () => {
      render(<Chart data={signed} series={three} stacked orientation="horizontal" />);
      expect(await press('0-0', '{ArrowRight}')).toBe('1-0');
      expect(await press('0-0', '{ArrowLeft}')).toBe('2-0');
      expect(await press('0-0', '{ArrowDown}')).toBe('0-1');
    });

    it('is one tab stop after the legend, and the focus target covers the bar', async () => {
      const user = userEvent.setup();
      render(<Chart />);
      await user.tab();
      await user.tab();
      await user.tab();
      expect(focused()).toBe(point('0-0'));
      const [x, width] = ['x', 'width'].map((name) => Number(point('0-0').getAttribute(name)));
      expect(x).toBeLessThan(bar(0, 0).left);
      expect(x! + width!).toBeGreaterThan(bar(0, 0).right);
    });

    it('hides the tooltip on Escape', async () => {
      render(<Chart />);
      act(() => point('0-0').focus());
      expect(query('.nt-chart-tooltip-title')).toHaveTextContent('Q1');
      await userEvent.setup().keyboard('{Escape}');
      expect(document.querySelector('.nt-chart-tooltip')).toBeNull();
    });
  });

  describe('pointer', () => {
    // jsdom lays nothing out: client coordinates are the drawing's.
    const hover = ({ left, right, top, bottom }: Bar) =>
      fireEvent.pointerMove(query('.nt-chart-interaction'), {
        clientX: (left + right) / 2,
        clientY: (top + bottom) / 2,
      });
    const active = () => query('.nt-chart-tooltip-row[data-active]').textContent;

    it.each([
      ['vertical', false],
      ['vertical', true],
      ['horizontal', false],
      ['horizontal', true],
    ] as const)('picks the bar under it and highlights its category (%s, stacked: %s)', (orientation, stacked) => {
      render(<Chart orientation={orientation} stacked={stacked} />);
      hover(bar(1, 2));
      expect(query('.nt-chart-tooltip-title')).toHaveTextContent('Q3');
      expect(active()).toBe('Mobile950');
      hover(bar(0, 2));
      expect(active()).toBe('Web1,100');
      const cursor = query('.nt-bar-chart-cursor');
      const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((name) => Number(cursor.getAttribute(name)));
      const under = bar(0, 2);
      expect(x).toBeLessThanOrEqual(under.left);
      expect(y).toBeLessThanOrEqual(under.top);
      expect(x! + width!).toBeGreaterThanOrEqual(under.right);
      expect(y! + height!).toBeGreaterThanOrEqual(under.bottom);
      // No line cursor and no markers: those are for points.
      expect(all('.nt-chart-cursor, .nt-chart-active-point')).toHaveLength(0);
      fireEvent.pointerLeave(query('.nt-chart-interaction'));
      expect(all('.nt-bar-chart-cursor')).toHaveLength(0);
    });
  });
});
