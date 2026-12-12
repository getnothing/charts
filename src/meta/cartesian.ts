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
    description:
      'The drawing, in px of the measured width (the default width on the server). `role="none"`: only the data points inside reach assistive technology; the grid, the ticks and the marks are `aria-hidden`.',
  },
  {
    className: 'nt-chart-grid',
    element: 'g',
    description: 'The grid: one line per tick of the values, horizontal, or vertical for horizontal bars.',
  },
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
      {
        name: 'data-hidden',
        values: 'present while the series is toggled off in the legend',
        description: "The series dims to 30 % and leaves the tooltip, the keyboard path and the points' names.",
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

/** The fill pattern of a series (areas, bars, the donut), declared inside its `.nt-chart-series` (ADR-003). */
export const FILL_ELEMENTS: ElementMeta[] = [
  {
    className: 'nt-chart-fill',
    element: 'pattern',
    description:
      "A series' fill pattern, with an id from `useId`: an 8px tile in the series colour, with marks over it.",
    dataAttributes: [
      {
        name: 'data-fill',
        values: 'diagonal | dots | cross-hatch | vertical',
        description: "The pattern, from the series' position. A solid fill needs no pattern.",
      },
    ],
  },
  { className: 'nt-chart-fill-base', element: 'rect', description: "The tile's ground." },
  {
    className: 'nt-chart-fill-mark',
    element: 'path',
    description: "The tile's marks: lines, or dots for `dots`.",
    dataAttributes: [{ name: 'data-dots', values: 'present on `dots`', description: 'Drawn as round dots.' }],
  },
];

/** The marks of an area series, inside `.nt-chart-marks` (ADR-022 §5). */
export const AREA_ELEMENTS: ElementMeta[] = [
  {
    className: 'nt-chart-series',
    element: 'g',
    description: 'One series: its colour and its fill pattern.',
    dataAttributes: [
      {
        name: 'data-series',
        values: '1 | 2 | 3 | 4 | 5',
        description: "The colour token in use, `--nt-chart-<n>`: the series' `color`, else its position.",
      },
      {
        name: 'data-fill',
        values: 'solid | diagonal | dots | cross-hatch | vertical',
        description: "The fill pattern, from the series' position; `solid` for every series without patterns.",
      },
      {
        name: 'data-hidden',
        values: 'present while the series is toggled off in the legend',
        description: "The series dims to 30 % and leaves the tooltip, the keyboard path and the points' names.",
      },
    ],
  },
  {
    className: 'nt-area-chart-gradient',
    element: 'linearGradient',
    description: "The area's fade, top to bottom of its shape, with an id from `useId`.",
  },
  {
    className: 'nt-area-chart-stop',
    element: 'stop',
    description: 'A stop of the fade, in the series colour: 10 % at the top, 0 at the bottom.',
    dataAttributes: [{ name: 'data-stop', values: 'start | end', description: 'The top or the bottom stop.' }],
  },
  ...FILL_ELEMENTS,
  {
    className: 'nt-area-chart-fill',
    element: 'path',
    description: 'The area, filled with its fade. In the legend and the tooltip swatch, a flat 20 % tint.',
  },
  {
    className: 'nt-area-chart-pattern',
    element: 'path',
    description: 'The area again, filled with its pattern, when the series has one (not on `solid`).',
  },
  {
    className: 'nt-chart-line',
    element: 'path',
    description: "The area's edge, `--nt-chart-stroke-width` wide: the running total when stacked.",
  },
];

/** The legend, between the header and the plot, when there is more than one series (ADR-022 §4). */
export const LEGEND_ELEMENTS: ElementMeta[] = [
  { className: 'nt-chart-legend', element: 'div', description: 'Holds the list of series.' },
  {
    className: 'nt-chart-legend-list',
    element: 'ul',
    description: 'One item per series, named by `labels.legend`. Wraps on narrow screens.',
  },
  { className: 'nt-chart-legend-item', element: 'li', description: 'One series.' },
  {
    className: 'nt-chart-legend-button',
    element: 'button',
    description:
      "ui's ghost `Button` with `aria-pressed`, pressed while the series shows; toggled with a click, Enter or Space. The last visible series is `aria-disabled` and described by `labels.lastVisible`.",
  },
  {
    className: 'nt-chart-swatch',
    element: 'svg',
    description: "The series' look: a sample of its line and marker, in the legend and the tooltip. Dims when off.",
  },
];

/** The interaction layer over the marks, then the tooltip in the plot (ADR-022 §4). */
export const INTERACTION_ELEMENTS: ElementMeta[] = [
  {
    className: 'nt-chart-interaction',
    element: 'g',
    description: 'Follows the pointer over the plot: hovering opens the tooltip at the nearest x value.',
  },
  {
    className: 'nt-chart-hit',
    element: 'rect',
    description: 'The invisible area over the plot that takes the pointer.',
  },
  {
    className: 'nt-chart-active',
    element: 'g',
    description: 'While a point is hovered or focused: the cursor line and the active points.',
  },
  { className: 'nt-chart-cursor', element: 'line', description: 'A vertical line at the active x value.' },
  {
    className: 'nt-chart-active-point',
    element: 'path',
    description: 'A larger marker on each visible series at the active x value, inside a `.nt-chart-series`.',
  },
  {
    className: 'nt-chart-points',
    element: 'g',
    description:
      '`role="group"`, named by `labels.points`: one tab stop, with ui\'s `RovingFocus`. Left and Right move along x, Home and End go to the first and last point, Up and Down move between series, Escape hides the tooltip. The arrow keys take the tooltip from the pointer until it moves again.',
  },
  {
    className: 'nt-chart-point',
    element: 'circle',
    description:
      'A focusable point, `role="img"`, named with its x value and every visible series\' value ("March 2026: Revenue 1,200; Costs 800") and described by its series\' label (`aria-description`), so points at one x differ. Invisible until focused from the keyboard, then ringed with ui\'s focus tokens.',
    dataAttributes: [
      {
        name: 'data-point',
        values: 'present on every point',
        description: 'Its series and its x position: `<series>-<column>`.',
      },
    ],
  },
  {
    className: 'nt-chart-tooltip',
    element: 'div',
    description:
      "ui's `Popper` with the Popover surface (it also has `nt-popover-content`), `aria-hidden`. Hover and focus open the same one; Escape hides it wherever the focus is (a ui `DismissableLayer`); it exits in 50 ms (`--nt-chart-tooltip-exit-duration`).",
    dataAttributes: [{ name: 'data-state', values: 'open | closed', description: 'Closed while it exits.' }],
  },
  { className: 'nt-chart-tooltip-title', element: 'div', description: 'The x value, in full.' },
  { className: 'nt-chart-tooltip-rows', element: 'div', description: 'A grid: swatch, label and value per series.' },
  {
    className: 'nt-chart-tooltip-row',
    element: 'div',
    description: 'One visible series with a value at this x.',
    dataAttributes: [
      {
        name: 'data-active',
        values: 'present on the hovered or focused series',
        description: 'Shown in full text colour.',
      },
    ],
  },
  { className: 'nt-chart-tooltip-label', element: 'span', description: "The series' label." },
  {
    className: 'nt-chart-tooltip-value',
    element: 'span',
    description: 'The value, formatted like the chart, right-aligned in tabular numbers.',
  },
];

/** The marks of a bar chart: its own cursor and line at zero, then the bars of each series (ADR-005). */
export const BAR_ELEMENTS: ElementMeta[] = [
  {
    className: 'nt-bar-chart-cursor',
    element: 'rect',
    description: 'While a bar is hovered or focused: the band of its category, behind the bars.',
  },
  {
    className: 'nt-bar-chart-baseline',
    element: 'line',
    description: 'A solid line at zero, only when a value is negative.',
  },
];

/** The bars of one series, inside `.nt-chart-marks`. */
export const BAR_SERIES_ELEMENTS: ElementMeta[] = [
  ...AREA_ELEMENTS.filter(({ className }) => className === 'nt-chart-series'),
  ...FILL_ELEMENTS,
  {
    className: 'nt-bar-chart-bar',
    element: 'rect',
    description: "One bar, filled with the series' colour or pattern. Square at zero.",
    dataAttributes: [
      {
        name: 'data-end',
        values: 'top | right | bottom | left',
        description:
          'The end rounded by `--nt-chart-bar-radius`: the side the bar grows to. Absent inside a stack, where only the outermost bar on each side of zero has one.',
      },
    ],
  },
];

/** The interaction layer of a bar chart: the same, without the line cursor and markers, and with a `rect` per bar. */
export const BAR_INTERACTION_ELEMENTS: ElementMeta[] = INTERACTION_ELEMENTS.filter(
  ({ className }) => !['nt-chart-active', 'nt-chart-cursor', 'nt-chart-active-point'].includes(className),
).map((element) => {
  if (element.className === 'nt-chart-interaction')
    return {
      ...element,
      description: 'Follows the pointer over the plot: hovering opens the tooltip at the nearest bar.',
    };
  if (element.className === 'nt-chart-points')
    return {
      ...element,
      description:
        '`role="group"`, named by `labels.points`: one tab stop, with ui\'s `RovingFocus`. Left and Right move along the categories and Up and Down between series; horizontal bars swap the two. On a stack, the keys between series follow the drawing. Home and End go to the first and last category, Escape hides the tooltip.',
    };
  if (element.className === 'nt-chart-point')
    return {
      ...element,
      element: 'rect',
      description:
        'The focus target of a bar, `role="img"`, named with its category and every visible series\' value ("Q1: Web 1,200; Mobile 800") and described by its series\' label (`aria-description`). A little larger than the bar, and invisible until focused from the keyboard, then ringed with ui\'s focus tokens.',
    };
  return element;
});

/** The data table, under the plot (ADR-022 §4). */
export const TABLE_ELEMENTS: ElementMeta[] = [
  {
    className: 'nt-chart-data',
    element: 'div',
    description: 'The disclosure and its table.',
    dataAttributes: [{ name: 'data-state', values: 'open | closed', description: 'Whether the table shows.' }],
  },
  {
    className: 'nt-chart-data-toggle',
    element: 'button',
    description: "ui's ghost `Button` with `aria-expanded`, text `labels.showData`. Closed by default.",
  },
  {
    className: 'nt-chart-table-scroll',
    element: 'div',
    description: 'Scrolls the table sideways rather than overflow a narrow screen.',
  },
  {
    className: 'nt-chart-table',
    element: 'table',
    description: 'The same data, formatted like the chart: x values as row headers, one column per series.',
  },
  {
    className: 'nt-chart-table-caption',
    element: 'caption',
    description: "The chart's title, visually hidden: the title shows right above.",
  },
];
