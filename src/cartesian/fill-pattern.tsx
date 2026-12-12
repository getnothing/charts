import type { FillPattern } from './patterns.ts';

/** The side of a pattern tile, in px of the drawing. */
export const TILE = 8;

/** The marks of each fill over the series colour, drawn in the page colour: lines, or dots for `dots`. */
const MARKS: Record<Exclude<FillPattern, 'solid'>, { d: string; dots?: boolean }> = {
  diagonal: { d: 'M-2,2l4,-4M0,8l8,-8M6,10l4,-4' },
  'cross-hatch': { d: 'M-2,2l4,-4M0,8l8,-8M6,10l4,-4M-2,6l4,4M0,0l8,8M6,-2l4,4' },
  dots: { d: 'M2,2h0M6,6h0', dots: true },
  vertical: { d: 'M4,0v8' },
};

export interface SeriesFillProps {
  /** Unique in the document: build it from `useId()`. Marks fill it with `fill: url(#<id>)`. */
  id: string;
  pattern: FillPattern;
}

/**
 * The fill of one series as an SVG `<pattern>` (ADR-022 §4): the series colour with page-coloured marks over it, so
 * fills differ without colour. Put it inside the series' `<g>`: a pattern's content inherits from where it is
 * declared, so `currentColor` is the series colour there, and under forced colours the system colours.
 */
export function SeriesFill({ id, pattern }: SeriesFillProps) {
  const marks = pattern === 'solid' ? undefined : MARKS[pattern];
  return (
    <pattern
      id={id}
      className="nt-chart-fill"
      data-fill={pattern}
      width={TILE}
      height={TILE}
      patternUnits="userSpaceOnUse"
    >
      <rect className="nt-chart-fill-base" width={TILE} height={TILE} />
      {marks ? <path className="nt-chart-fill-mark" data-dots={marks.dots ? '' : undefined} d={marks.d} /> : null}
    </pattern>
  );
}
