// Patterns for lines (ADR-022 §4): each series gets a dash array and a marker shape from its position, so colour is
// never the only cue. The dash arrays themselves live in CSS (`[data-pattern]`), where a theme can change them.

export const LINE_PATTERNS = ['solid', 'dashed', 'dotted', 'dash-dot', 'long-dash'] as const;
export const MARKER_SHAPES = ['circle', 'square', 'triangle', 'diamond', 'cross'] as const;

export type LinePattern = (typeof LINE_PATTERNS)[number];
export type MarkerShape = (typeof MARKER_SHAPES)[number];

/** The pattern and marker of the series at this position; a sixth series starts over. */
export function seriesPattern(index: number): { pattern: LinePattern; marker: MarkerShape } {
  const at = index % LINE_PATTERNS.length;
  return { pattern: LINE_PATTERNS[at] ?? 'solid', marker: MARKER_SHAPES[at] ?? 'circle' };
}

/** Half the width of a marker, in px: a 7px mark reads next to a 1.5px line without hiding its neighbours. */
export const MARKER_RADIUS = 3.5;

const r2 = (value: number): number => Math.round(value * 100) / 100;

/**
 * The path of one marker centred on (x, y). Shapes of equal visual weight: the square and the diamond are a little
 * smaller and larger than the circle's box, the triangle sits on its centroid.
 */
export function markerPath(shape: MarkerShape, x: number, y: number, radius = MARKER_RADIUS): string {
  const [cx, cy] = [r2(x), r2(y)];
  switch (shape) {
    case 'circle':
      return `M${r2(cx - radius)},${cy}a${radius},${radius} 0 1,0 ${radius * 2},0a${radius},${radius} 0 1,0 ${-radius * 2},0`;
    case 'square': {
      const half = r2(radius * 0.9);
      return `M${r2(cx - half)},${r2(cy - half)}h${half * 2}v${half * 2}h${-half * 2}Z`;
    }
    case 'triangle': {
      const half = r2(radius * 1.15);
      return `M${cx},${r2(cy - radius * 1.25)}L${r2(cx + half)},${r2(cy + radius * 0.75)}L${r2(cx - half)},${r2(cy + radius * 0.75)}Z`;
    }
    case 'diamond': {
      const half = r2(radius * 1.3);
      return `M${cx},${r2(cy - half)}L${r2(cx + half)},${cy}L${cx},${r2(cy + half)}L${r2(cx - half)},${cy}Z`;
    }
    case 'cross': {
      const half = r2(radius * 0.85);
      return `M${r2(cx - half)},${r2(cy - half)}L${r2(cx + half)},${r2(cy + half)}M${r2(cx + half)},${r2(cy - half)}L${r2(cx - half)},${r2(cy + half)}`;
    }
  }
}
