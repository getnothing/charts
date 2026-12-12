import { firstPoint, movePoint, nearestColumn, pointName, reachable, summarize } from './points.ts';
import type { Cell, PointGrid } from './points.ts';

const grid = (hidden: boolean[] = [false, false, false]): PointGrid => ({
  columns: ['Jan', 'Feb', 'Mar', 'Apr'],
  series: [
    { label: 'Revenue', color: 1, values: [1, null, 3, 4], hidden: hidden[0] ?? false },
    { label: 'Costs', color: 2, values: [5, 6, 7, 8], hidden: hidden[1] ?? false },
    { label: 'Margin', color: 3, values: [null, 2, 4, null], hidden: hidden[2] ?? false },
  ],
});

const at = (series: number, column: number): Cell => ({ series, column });

describe('movePoint', () => {
  it('moves along x in the same series with Left and Right, over its gaps', () => {
    expect(movePoint(grid(), at(0, 0), 'ArrowRight')).toEqual(at(0, 2));
    expect(movePoint(grid(), at(0, 2), 'ArrowLeft')).toEqual(at(0, 0));
    expect(movePoint(grid(), at(1, 1), 'ArrowRight')).toEqual(at(1, 2));
  });

  it('goes to the first and last point of the series with Home and End', () => {
    expect(movePoint(grid(), at(2, 2), 'Home')).toEqual(at(2, 1));
    expect(movePoint(grid(), at(2, 1), 'End')).toEqual(at(2, 2));
    expect(movePoint(grid(), at(1, 2), 'End')).toEqual(at(1, 3));
  });

  it('moves between the series that have a value at this x with Up and Down', () => {
    expect(movePoint(grid(), at(0, 0), 'ArrowDown')).toEqual(at(1, 0));
    // Margin has no value in January: Down stays on Costs.
    expect(movePoint(grid(), at(1, 0), 'ArrowDown')).toEqual(at(1, 0));
    expect(movePoint(grid(), at(2, 1), 'ArrowUp')).toEqual(at(1, 1));
    // Revenue has a gap in February: Up from Costs has nowhere to go.
    expect(movePoint(grid(), at(1, 1), 'ArrowUp')).toEqual(at(1, 1));
    expect(movePoint(grid(), at(0, 2), 'ArrowDown')).toEqual(at(1, 2));
  });

  it('skips hidden series', () => {
    const hidden = grid([false, true, false]);
    expect(movePoint(hidden, at(0, 2), 'ArrowDown')).toEqual(at(2, 2));
    expect(movePoint(hidden, at(2, 2), 'ArrowUp')).toEqual(at(0, 2));
  });

  it('follows the stack with Up and Down when the series are stacked, the first at the bottom', () => {
    const stacked = { ...grid(), stacked: true };
    expect(movePoint(stacked, at(0, 2), 'ArrowUp')).toEqual(at(1, 2));
    expect(movePoint(stacked, at(1, 2), 'ArrowUp')).toEqual(at(2, 2));
    expect(movePoint(stacked, at(2, 2), 'ArrowUp')).toEqual(at(2, 2));
    expect(movePoint(stacked, at(2, 2), 'ArrowDown')).toEqual(at(1, 2));
    expect(movePoint(stacked, at(0, 2), 'ArrowDown')).toEqual(at(0, 2));
    // Over gaps and hidden series, as in series order.
    expect(movePoint({ ...stacked, series: grid([false, true, false]).series }, at(0, 2), 'ArrowUp')).toEqual(at(2, 2));
  });

  it('swaps the axes when the columns run down the plot: Up and Down along them, Left and Right between series', () => {
    const horizontal = { ...grid(), horizontal: true };
    expect(movePoint(horizontal, at(0, 0), 'ArrowDown')).toEqual(at(0, 2));
    expect(movePoint(horizontal, at(0, 2), 'ArrowUp')).toEqual(at(0, 0));
    expect(movePoint(horizontal, at(1, 3), 'ArrowDown')).toEqual(at(1, 3));
    expect(movePoint(horizontal, at(0, 0), 'ArrowRight')).toEqual(at(1, 0));
    expect(movePoint(horizontal, at(2, 1), 'ArrowLeft')).toEqual(at(1, 1));
    expect(movePoint(horizontal, at(0, 0), 'ArrowLeft')).toEqual(at(0, 0));
    expect(movePoint(horizontal, at(2, 2), 'Home')).toEqual(at(2, 1));
    expect(movePoint(horizontal, at(2, 1), 'End')).toEqual(at(2, 2));
    // Stacked or not, Right goes to the next series: outward along a stack that starts on the left.
    const stacked = { ...horizontal, stacked: true };
    expect(movePoint(stacked, at(0, 2), 'ArrowRight')).toEqual(at(1, 2));
    expect(movePoint(stacked, at(1, 2), 'ArrowLeft')).toEqual(at(0, 2));
    expect(movePoint(stacked, at(0, 0), 'ArrowDown')).toEqual(at(0, 2));
  });

  it('follows the drawing of a stack with negative values: they sit below zero, the last one lowest', () => {
    // Drawn from the top: series 2 (+1), 0 (+3), then zero, 1 (-2), 3 (-4).
    const mixed: PointGrid = {
      columns: ['Q1'],
      stacked: true,
      series: [3, -2, 1, -4].map((value, index) => ({
        label: `S${index}`,
        color: index + 1,
        values: [value],
        hidden: false,
      })),
    };
    const path = (start: number, key: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight', of = mixed) => {
      const visited = [start];
      for (;;) {
        const next = movePoint(of, at(visited.at(-1)!, 0), key).series;
        if (next === visited.at(-1)) return visited;
        visited.push(next);
      }
    };
    expect(path(2, 'ArrowDown')).toEqual([2, 0, 1, 3]);
    expect(path(3, 'ArrowUp')).toEqual([3, 1, 0, 2]);
    expect(path(3, 'ArrowRight', { ...mixed, horizontal: true })).toEqual([3, 1, 0, 2]);
    expect(path(2, 'ArrowLeft', { ...mixed, horizontal: true })).toEqual([2, 0, 1, 3]);
  });

  it('never wraps around: a key with nowhere to go keeps the point', () => {
    expect(movePoint(grid(), at(1, 3), 'ArrowRight')).toEqual(at(1, 3));
    expect(movePoint(grid(), at(1, 0), 'ArrowLeft')).toEqual(at(1, 0));
    expect(movePoint(grid(), at(0, 0), 'ArrowUp')).toEqual(at(0, 0));
  });
});

describe('firstPoint and reachable', () => {
  it('starts on the first point of the first visible series', () => {
    expect(firstPoint(grid())).toEqual(at(0, 0));
    expect(firstPoint(grid([true, true, false]))).toEqual(at(2, 1));
    expect(firstPoint({ columns: [], series: [] })).toBeUndefined();
  });

  it('reaches a point only when its series shows and has a value there', () => {
    expect(reachable(grid(), at(0, 1))).toBe(false);
    expect(reachable(grid([false, true, false]), at(1, 1))).toBe(false);
    expect(reachable(grid(), at(1, 1))).toBe(true);
    expect(reachable(grid(), at(5, 0))).toBe(false);
  });
});

describe('pointName', () => {
  const format = (value: number) => value.toFixed(1);

  it('says the x value and every visible series that has a value there', () => {
    expect(pointName(summarize(grid(), 1), format)).toBe('Feb: Costs 6.0; Margin 2.0');
    expect(pointName(summarize(grid([false, true, false]), 2), format)).toBe('Mar: Revenue 3.0; Margin 4.0');
  });

  it('says the x value alone when no series has a value there', () => {
    expect(pointName(summarize(grid([false, true, false]), 3), format)).toBe('Apr: Revenue 4.0');
    expect(pointName(summarize(grid([true, true, true]), 0), format)).toBe('Jan');
  });
});

describe('nearestColumn', () => {
  it('finds the column nearest a position, the earlier one on a tie', () => {
    const positions = [10, 20, 40];
    expect(nearestColumn(positions, 0)).toBe(0);
    expect(nearestColumn(positions, 14)).toBe(0);
    expect(nearestColumn(positions, 15)).toBe(0);
    expect(nearestColumn(positions, 16)).toBe(1);
    expect(nearestColumn(positions, 31)).toBe(2);
    expect(nearestColumn(positions, 99)).toBe(2);
    expect(nearestColumn([], 5)).toBeUndefined();
  });
});
