import {
  BAR_ELEMENTS,
  BAR_INTERACTION_ELEMENTS,
  BAR_SERIES_ELEMENTS,
  FRAME_ELEMENTS,
  LEGEND_ELEMENTS,
  TABLE_ELEMENTS,
} from '../../meta/cartesian.ts';
import type { ChartMeta } from '../../meta/types.ts';

export const meta: ChartMeta = {
  name: 'BarChart',
  slug: 'bar-chart',
  status: 'experimental',
  since: '0.5.0',
  description:
    'One or more series of bars over categories, side by side or stacked, upright or horizontal, on the cartesian frame. Bars grow from zero, negative values the other way, and are rounded at that end only; with more than one series each has its own fill pattern. A legend toggles series, the bars are one tab stop with a tooltip on hover and focus, and "Show data" opens a table. The arrow keys follow the drawing: along the categories (Left and Right, or Up and Down when horizontal) and between series on the other axis. Renders on the server at a default width, then follows its container.',
  parts: [
    {
      name: 'BarChart',
      element: 'figure',
      className: 'nt-bar-chart',
      description:
        '`role="group"`, labelled by the title and described by the description. Also has the frame\'s class, `nt-chart`. Extends native `<figure>` props.',
      props: [
        {
          name: 'data',
          type: 'readonly Datum[]',
          required: true,
          description: 'One object per category, in the order they are drawn.',
        },
        {
          name: 'x',
          type: 'keyof Datum',
          required: true,
          description:
            'The field that holds the category, in both orientations: strings, numbers or `Date`s (UTC), each in a band of its own, in data order.',
        },
        {
          name: 'series',
          type: 'readonly { key: keyof Datum; label: string; color?: 1 | 2 | 3 | 4 | 5 }[]',
          required: true,
          description:
            "The bars of each category, in order; stacked, the first is nearest to zero. `key` names a numeric field (`null` is a gap); `color` picks `--nt-chart-<n>`, by default the series' position. The fill pattern comes from the position.",
        },
        {
          name: 'title',
          type: 'string',
          required: true,
          description: 'Names the chart: shown above it and its accessible name.',
        },
        {
          name: 'description',
          type: 'string',
          description: 'Says what the chart shows: shown under the title and its accessible description.',
        },
        {
          name: 'locale',
          type: 'string | readonly string[]',
          default: "'en-US'",
          description:
            'Locale of the numbers and dates, as `Intl` takes it. A fixed default, so the server and the browser agree.',
        },
        {
          name: 'format',
          type: '{ value?: Intl.NumberFormatOptions; x?: Intl.DateTimeFormatOptions | Intl.NumberFormatOptions }',
          description:
            '`Intl` options of the values and of the categories. Dates default to labels sized to their spacing, in UTC.',
        },
        {
          name: 'height',
          type: 'number',
          default: '240',
          description:
            'Height of the plot with the labels under it, in px. The width follows the container. Give horizontal bars more when there are many categories.',
        },
        {
          name: 'orientation',
          type: "'vertical' | 'horizontal'",
          default: "'vertical'",
          description:
            'Which way the bars grow. `horizontal` leaves room for long category names, and swaps the arrow keys: Up and Down move along the categories.',
        },
        {
          name: 'stacked',
          type: 'boolean',
          default: 'false',
          description:
            'Stacks the bars of each category, so the whole reads as their total; otherwise they stand side by side. Negative values stack the other way from zero. The keys between series then follow the stack as drawn.',
        },
        {
          name: 'patterns',
          type: "'auto' | 'always' | 'never'",
          default: "'auto'",
          description:
            'When series get their own fill pattern (solid, diagonal hatch, dots, cross-hatch, vertical lines): with more than one series (`auto`), always, or never. Colour is then never the only cue.',
        },
        {
          name: 'labels',
          type: '{ legend?: string; lastVisible?: string; points?: string; showData?: string; x?: string }',
          description:
            "The chart's own words, to translate: the legend's name (`'Legend'`), why the last series stays on (`'At least one series stays visible.'`), the points' group name (`'Data points'`), the table's button (`'Show data'`) and its category column header (the `x` field's name).",
        },
      ],
      dataAttributes: [
        { name: 'data-orientation', values: 'vertical | horizontal', description: 'Set by `orientation`.' },
        { name: 'data-stacked', values: 'present when stacked', description: 'Set by `stacked`.' },
        {
          name: 'data-measured',
          values: 'present once the container is measured',
          description: 'Absent on the server and before the first `ResizeObserver` callback.',
        },
        { name: 'data-empty', values: 'present when no value is finite', description: 'Only the frame is drawn.' },
        {
          name: 'data-patterns',
          values: 'present when series get patterns',
          description: 'Set by `patterns`: with more than one series by default.',
        },
      ],
      elements: [
        ...FRAME_ELEMENTS.slice(0, 4),
        ...LEGEND_ELEMENTS,
        ...FRAME_ELEMENTS.slice(4, -1),
        ...BAR_ELEMENTS,
        ...FRAME_ELEMENTS.slice(-1),
        ...BAR_SERIES_ELEMENTS,
        ...BAR_INTERACTION_ELEMENTS,
        ...TABLE_ELEMENTS,
      ],
    },
  ],
};
