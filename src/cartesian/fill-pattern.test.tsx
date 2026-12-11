import { render } from '@testing-library/react';
import { useId } from 'react';

import { SeriesFill } from './fill-pattern.tsx';
import { FILL_PATTERNS, fillPattern, patternsOn } from './patterns.ts';

/** What Area and Bar render: one fill per series, inside the series' group, with an id from useId. */
function Fills() {
  const id = useId();
  return (
    <svg>
      {FILL_PATTERNS.map((pattern, index) => (
        <g key={pattern} className="nt-chart-series" data-series={index + 1}>
          <SeriesFill id={`${id}-fill-${index}`} pattern={fillPattern(index)} />
        </g>
      ))}
    </svg>
  );
}

describe('fill patterns', () => {
  it('has five fills, assigned by position and starting over after five', () => {
    expect(FILL_PATTERNS).toEqual(['solid', 'diagonal', 'dots', 'cross-hatch', 'vertical']);
    expect([0, 1, 2, 3, 4, 5].map(fillPattern)).toEqual([...FILL_PATTERNS, 'solid']);
  });

  it('renders each fill as an SVG pattern: the series colour, with marks over it but on solid', () => {
    const { container } = render(<Fills />);
    const patterns = [...container.querySelectorAll('pattern')];
    expect(patterns.map((pattern) => pattern.getAttribute('data-fill'))).toEqual([...FILL_PATTERNS]);
    for (const pattern of patterns) {
      expect(pattern).toHaveAttribute('patternUnits', 'userSpaceOnUse');
      expect(pattern.querySelector('.nt-chart-fill-base')).not.toBeNull();
      expect(pattern.querySelector('.nt-chart-fill-mark') === null).toBe(pattern.dataset.fill === 'solid');
    }
  });

  it('gives every pattern an id unique in the document, also across charts', () => {
    const { container } = render(
      <>
        <Fills />
        <Fills />
      </>,
    );
    const ids = [...container.querySelectorAll('pattern')].map((pattern) => pattern.id);
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(10);
  });
});

describe('patternsOn', () => {
  it('patterns more than one series by default, any with "always", none with "never"', () => {
    expect([patternsOn('auto', 1), patternsOn('auto', 2)]).toEqual([false, true]);
    expect([patternsOn('always', 1), patternsOn('never', 3)]).toEqual([true, false]);
  });
});
