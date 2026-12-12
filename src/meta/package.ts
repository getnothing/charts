// The package-level sources of truth of the contract: the cascade layer and the geometry tokens charts own.
import type { TokenMeta } from './types.ts';

/**
 * The cascade layer of every chart rule. `src/charts.css` repeats ui's layer statement with it appended, so the
 * order holds whichever stylesheet loads first (ADR-022 §1).
 */
export const LAYER = 'nothing.charts';

/**
 * Geometry tokens, declared in `src/styles/tokens.css` in ui's `nothing.tokens` layer so a theme or an app overrides
 * them like any ui token. Values from ADR-022 §5. Experimental until the first chart types settle them.
 */
export const TOKENS: readonly TokenMeta[] = [
  {
    name: '--nt-chart-stroke-width',
    value: '1.5px',
    description: 'Width of lines and outlines of marks.',
    status: 'experimental',
  },
  {
    name: '--nt-chart-grid-dash',
    value: '3 3',
    description: 'Dash array of the grid lines.',
    status: 'experimental',
  },
  {
    name: '--nt-chart-bar-radius',
    value: 'var(--nt-radius-sm)',
    description: 'Corner radius of the end of a bar; the base is square.',
    status: 'experimental',
  },
];
