/**
 * Shape of the `src/charts/<slug>/<slug>.meta.ts` files: the source of truth of a chart's public contract (ADR-001,
 * after ui's ADR-011 and ADR-020). `contract.json`, the docs and the checks are generated from it. Not shipped in the
 * runtime build.
 */

/** Marks a chart, part, prop, data attribute or token as deprecated (ui ADR-020 §2). */
export interface Deprecation {
  /** Version that deprecated it, e.g. `0.3.0`: the release that ships the deprecation. */
  since: string;
  /** First version allowed to remove it: the next minor at the earliest in 0.x, the next major from 1.0. */
  removeIn: string;
  /** What to use instead, in the same scope: a slug, a part, a prop, a data attribute or a token name. */
  replacement?: string;
  /** One sentence, shown in warnings and docs. */
  reason: string;
}

/** Every chart starts `experimental` (ADR-022 §1); `deprecated` requires a `deprecated` field. */
export type ChartStatus = 'experimental' | 'stable' | 'deprecated';

export interface PropMeta {
  name: string;
  /** TypeScript type as the user writes it, e.g. `'auto' | 'always' | 'never'`. */
  type: string;
  default?: string;
  required?: boolean;
  description: string;
  deprecated?: Deprecation;
}

export interface DataAttributeMeta {
  name: string;
  /** `a | b | c` for a closed list of values; free text (`present when …`) for a presence attribute. */
  values: string;
  description: string;
  deprecated?: Deprecation;
}

/**
 * An element a part renders, styled through its class: a public styling hook (charts ADR-002). Its class is
 * `nt-<slug>-<name>`, or `nt-chart-<name>` for the cartesian frame every chart with axes shares.
 */
export interface ElementMeta {
  className: string;
  /** Rendered element, e.g. `g` or `path`. */
  element: string;
  description: string;
  dataAttributes?: DataAttributeMeta[];
}

export interface PartMeta {
  /** Exported name, e.g. `Sparkline`. */
  name: string;
  /** Rendered element, e.g. `svg`, or the ui primitive it wraps. */
  element: string;
  /** Class the part renders, `nt-<slug>` or `nt-<slug>-<part>`: a public styling hook. */
  className?: string;
  description: string;
  /** Props added on top of the native element props. Engine (d3) types never appear here (ADR-022 §1). */
  props: PropMeta[];
  dataAttributes?: DataAttributeMeta[];
  /** The elements inside the part that carry a class, in document order. */
  elements?: ElementMeta[];
  deprecated?: Deprecation;
}

export interface ChartMeta {
  name: string;
  /** kebab-case id, also the folder name: `src/charts/<slug>/`. */
  slug: string;
  status: ChartStatus;
  deprecated?: Deprecation;
  /** First version that shipped the chart. */
  since: string;
  description: string;
  parts: PartMeta[];
}

/** A token owned by this package (ADR-022 §1: geometry only; the colours belong to ui). */
export interface TokenMeta {
  /** Full custom property name, `--nt-chart-…`. */
  name: string;
  /** The value `src/styles/tokens.css` declares. */
  value: string;
  description: string;
  status: ChartStatus;
  deprecated?: Deprecation;
}
