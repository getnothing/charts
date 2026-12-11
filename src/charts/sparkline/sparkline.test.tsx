import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

import { Sparkline } from './sparkline.tsx';

const source = readFileSync(join(import.meta.dirname, 'sparkline.tsx'), 'utf8');
const stylesheet = readFileSync(join(import.meta.dirname, 'sparkline.css'), 'utf8');

/** A runtime whose default locale is French: `Intl.NumberFormat()` without a locale groups with a narrow space. */
function frenchRuntime(): void {
  const Native = Intl.NumberFormat;
  const French = function NumberFormat(locales?: string | readonly string[], options?: Intl.NumberFormatOptions) {
    return new Native(locales ?? 'fr-FR', options);
  } as unknown as typeof Intl.NumberFormat;
  vi.spyOn(Intl, 'NumberFormat').mockImplementation(French);
}

function svg(): SVGSVGElement {
  const element = document.querySelector('svg.nt-sparkline');
  if (!(element instanceof SVGSVGElement)) throw new Error('no sparkline rendered');
  return element;
}

describe('Sparkline', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('accessible name', () => {
    it('summarises the first, last, minimum and maximum values, after the title', () => {
      render(<Sparkline title="Revenue" data={[1200, 980, 1600, 1450]} />);
      expect(
        screen.getByRole('img', {
          name: 'Revenue: 4 values, first 1,200, last 1,450, minimum 980, maximum 1,600',
        }),
      ).toBeInTheDocument();
    });

    it('formats the numbers with Intl, in the given locale and options', () => {
      render(
        <Sparkline
          title="Conversion"
          data={[0.0125, 0.02, 0.018]}
          locale="fr-FR"
          formatOptions={{ style: 'percent', maximumFractionDigits: 1 }}
        />,
      );
      const name = screen.getByRole('img').getAttribute('aria-label');
      const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });
      expect(name).toBe(
        `Conversion: 3 values, first ${percent.format(0.0125)}, last ${percent.format(0.018)}, minimum ${percent.format(0.0125)}, maximum ${percent.format(0.02)}`,
      );
    });

    it("formats in en-US by default, whatever the runtime's locale, so the server and the browser agree", () => {
      frenchRuntime();
      render(<Sparkline title="Revenue" data={[1200, 980, 1600, 1450]} />);
      expect(
        screen.getByRole('img', {
          name: 'Revenue: 4 values, first 1,200, last 1,450, minimum 980, maximum 1,600',
        }),
      ).toBeInTheDocument();
    });

    it('formats the count in the given locale too', () => {
      render(<Sparkline data={Array.from({ length: 1200 }, (_, index) => index)} locale="de-DE" />);
      expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/^1\.200 values, /);
    });

    it('reads without a title', () => {
      render(<Sparkline data={[3, 1, 2]} />);
      expect(screen.getByRole('img', { name: '3 values, first 3, last 2, minimum 1, maximum 3' })).toBeInTheDocument();
    });

    it('skips missing values in the summary', () => {
      render(<Sparkline title="Visits" data={[null, 5, Number.NaN, 9, null]} />);
      expect(
        screen.getByRole('img', { name: 'Visits: 2 values, first 5, last 9, minimum 5, maximum 9' }),
      ).toBeInTheDocument();
    });

    it('takes `label` instead of the generated summary', () => {
      render(<Sparkline title="Revenue" data={[1, 2, 3]} label="Revenue is up 3 % this week" />);
      expect(screen.getByRole('img', { name: 'Revenue is up 3 % this week' })).toBeInTheDocument();
    });

    it('keeps the summary when `label` is empty, so the image is never unnamed', () => {
      render(<Sparkline title="Revenue" data={[1, 2]} label="" />);
      expect(
        screen.getByRole('img', { name: 'Revenue: 2 values, first 1, last 2, minimum 1, maximum 2' }),
      ).toBeInTheDocument();
    });

    it('summarises a long series', () => {
      const data = Array.from({ length: 200_000 }, (_, index) => index % 1000);
      render(<Sparkline data={data} />);
      expect(
        screen.getByRole('img', { name: '200,000 values, first 0, last 999, minimum 0, maximum 999' }),
      ).toBeInTheDocument();
    });
  });

  describe('drawing', () => {
    it('is a viewBox SVG that stretches, with a non-scaling stroke', () => {
      render(<Sparkline data={[1, 3, 2]} />);
      expect(svg()).toHaveAttribute('viewBox', '0 0 100 100');
      expect(svg()).toHaveAttribute('preserveAspectRatio', 'none');
      const line = svg().querySelector('.nt-sparkline-line');
      expect(line).toHaveAttribute('vector-effect', 'non-scaling-stroke');
      expect(line).toHaveAttribute('d', 'M0,100L50,0L100,50');
    });

    it('draws the line variant without an area, and the area variant with both', () => {
      const { rerender } = render(<Sparkline data={[1, 2]} />);
      expect(svg()).toHaveAttribute('data-variant', 'line');
      expect(svg().querySelector('.nt-sparkline-area')).toBeNull();
      rerender(<Sparkline data={[1, 2]} variant="area" />);
      expect(svg()).toHaveAttribute('data-variant', 'area');
      expect(svg().querySelector('.nt-sparkline-area')?.getAttribute('d')).toMatch(/^M0,100L100,0L100,100L0,100Z$/);
      expect(svg().querySelector('.nt-sparkline-line')).not.toBeNull();
    });

    it('marks the last value with a dot only when asked', () => {
      const { rerender } = render(<Sparkline data={[4, 2, 8]} />);
      expect(svg().querySelector('.nt-sparkline-dot')).toBeNull();
      rerender(<Sparkline data={[4, 2, 8, null]} dot />);
      const dot = svg().querySelector('.nt-sparkline-dot');
      expect(dot).toHaveAttribute('d', 'M66.667,0h0');
      expect(dot).toHaveAttribute('vector-effect', 'non-scaling-stroke');
      expect(svg()).toHaveAttribute('data-dot', '');
    });

    it('breaks the line at missing values', () => {
      render(<Sparkline data={[1, null, 3, 2]} />);
      expect(svg().querySelector('.nt-sparkline-line')?.getAttribute('d')?.match(/M/g)).toHaveLength(2);
    });

    it('centres a flat series', () => {
      render(<Sparkline data={[5, 5, 5]} />);
      expect(svg().querySelector('.nt-sparkline-line')).toHaveAttribute('d', 'M0,50L50,50L100,50');
    });

    it('takes its colour from the series token, the first by default', () => {
      const { rerender } = render(<Sparkline data={[1, 2]} />);
      expect(svg()).toHaveAttribute('data-series', '1');
      rerender(<Sparkline data={[1, 2]} series={3} />);
      expect(svg()).toHaveAttribute('data-series', '3');
    });

    it('passes native props and merges the class name', () => {
      render(<Sparkline data={[1, 2]} className="trend" data-testid="spark" width={120} />);
      expect(screen.getByTestId('spark')).toHaveClass('nt-sparkline', 'trend');
      expect(screen.getByTestId('spark')).toHaveAttribute('width', '120');
    });
  });

  describe('size', () => {
    beforeEach(() => {
      const style = document.createElement('style');
      style.textContent = stylesheet;
      document.head.append(style);
    });

    afterEach(() => {
      document.head.querySelectorAll('style').forEach((style) => style.remove());
    });

    it('fills the inline size of its container and is 2rem tall by default', () => {
      render(<Sparkline data={[1, 2]} />);
      const style = getComputedStyle(svg());
      expect(style.inlineSize).toBe('100%');
      expect(style.blockSize).toBe('32px');
    });

    it('leaves the size to the `width` and `height` attributes when they are given', () => {
      render(<Sparkline data={[1, 2]} width={120} height={40} />);
      const style = getComputedStyle(svg());
      expect(style.inlineSize).not.toBe('100%');
      expect(style.blockSize).not.toBe('32px');
    });

    it('keeps the default of the dimension that is not given', () => {
      const { rerender } = render(<Sparkline data={[1, 2]} width={120} />);
      expect(getComputedStyle(svg()).blockSize).toBe('32px');
      rerender(<Sparkline data={[1, 2]} height={40} />);
      expect(getComputedStyle(svg()).inlineSize).toBe('100%');
    });
  });

  describe('an empty series', () => {
    it.each([[[]], [[null, Number.NaN, Number.POSITIVE_INFINITY]]])('draws nothing and says so (%j)', (data) => {
      render(<Sparkline title="Revenue" data={data} dot variant="area" />);
      expect(screen.getByRole('img', { name: 'Revenue: no data' })).toHaveAttribute('data-empty', '');
      expect(svg().querySelector('path')).toBeNull();
    });

    it('says "No data" without a title', () => {
      render(<Sparkline data={[]} />);
      expect(screen.getByRole('img', { name: 'No data' })).toBeInTheDocument();
    });
  });

  describe('a single point', () => {
    it('names the one value and shows it as a dot in the middle', () => {
      render(<Sparkline title="Signups" data={[42]} />);
      expect(screen.getByRole('img', { name: 'Signups: 1 value, 42' })).not.toHaveAttribute('data-empty');
      expect(svg().querySelector('.nt-sparkline-dot')).toHaveAttribute('d', 'M50,50h0');
      expect(svg().querySelector('.nt-sparkline-area')).toBeNull();
    });

    it('keeps the point at its place in the series', () => {
      render(<Sparkline data={[null, 42]} />);
      expect(svg().querySelector('.nt-sparkline-dot')).toHaveAttribute('d', 'M100,50h0');
    });
  });

  describe('on the server', () => {
    it('renders to a string with no hooks, effects or client directive', () => {
      const html = renderToString(<Sparkline title="Revenue" data={[1, 4, 2]} variant="area" dot series={2} />);
      expect(html).toMatch(/^<svg [^>]*role="img"/);
      expect(html).toContain('aria-label="Revenue: 3 values, first 1, last 2, minimum 1, maximum 4"');
      expect(html).toContain('preserveAspectRatio="none"');
      expect(html).toContain('class="nt-sparkline-area"');
      expect(html).toContain('class="nt-sparkline-dot"');
      expect(source).not.toMatch(/^\s*['"]use client['"]/m);
      expect(source).not.toMatch(/\buse[A-Z]\w*\(/);
    });

    it('renders the same markup on the server and in the browser', () => {
      const element = <Sparkline title="Revenue" data={[1, 4, 2]} variant="area" dot />;
      const html = renderToString(element);
      const { container } = render(element);
      expect(container.innerHTML).toBe(html);
    });
  });
});
