// The elements of the cartesian frame (src/cartesian/), listed in the meta of every chart that renders it (charts
// ADR-002): their `nt-chart-*` classes and data attributes are the same in Line, Area and Bar.
import type { ElementMeta } from './types.ts';

/** The frame around the marks, in document order. */
export const FRAME_ELEMENTS: ElementMeta[] = [
  {
    className: 'nt-chart',
    element: 'figure',
    description: "The part's own element: the class every chart with axes shares, with the chart's own class.",
  },
  {
    className: 'nt-chart-header',
    element: 'figcaption',
    description: 'Holds the title and the description, above the plot.',
  },
  { className: 'nt-chart-title', element: 'span', description: "The title: the chart's accessible name." },
  {
    className: 'nt-chart-description',
    element: 'span',
    description: "The description, when given: the chart's accessible description.",
  },
  {
    className: 'nt-chart-plot',
    element: 'div',
    description: 'The box the chart measures with `ResizeObserver`: the SVG is laid out for its width.',
  },
  {
    className: 'nt-chart-svg',
    element: 'svg',
    description: 'The drawing, in px of the measured width (the default width on the server). `aria-hidden` for now.',
  },
  { className: 'nt-chart-grid', element: 'g', description: 'The horizontal grid: one line per y tick.' },
  {
    className: 'nt-chart-grid-line',
    element: 'line',
    description: 'A grid line: dashed `--nt-chart-grid-dash`, in `--nt-border` at 50 %.',
  },
  {
    className: 'nt-chart-axis',
    element: 'g',
    description: 'The tick labels of one axis. No axis line and no tick lines.',
    dataAttributes: [{ name: 'data-axis', values: 'x | y', description: 'Which axis.' }],
  },
  {
    className: 'nt-chart-tick',
    element: 'text',
    description:
      'A tick label, in `--nt-text-subtle` with tabular numbers. Ticks drop out before they come closer than 8px.',
  },
  { className: 'nt-chart-marks', element: 'g', description: 'The marks of every series, over the grid.' },
];

/** The marks of a line series, inside `.nt-chart-marks`. */
export const LINE_ELEMENTS: ElementMeta[] = [
  {
    className: 'nt-chart-series',
    element: 'g',
    description: 'One series: its colour, dash array and marker shape.',
    dataAttributes: [
      {
        name: 'data-series',
        values: '1 | 2 | 3 | 4 | 5',
        description: "The colour token in use, `--nt-chart-<n>`: the series' `color`, else its position.",
      },
      {
        name: 'data-pattern',
        values: 'solid | dashed | dotted | dash-dot | long-dash',
        description: "The line's dash array, from the series' position.",
      },
      {
        name: 'data-marker',
        values: 'circle | square | triangle | diamond | cross',
        description: "The marker shape, from the series' position.",
      },
    ],
  },
  { className: 'nt-chart-line', element: 'path', description: 'The line, `--nt-chart-stroke-width` wide.' },
  {
    className: 'nt-chart-marker',
    element: 'path',
    description:
      'The markers, one shape per point, while points are far enough apart; a point with no neighbour always has one.',
  },
];
