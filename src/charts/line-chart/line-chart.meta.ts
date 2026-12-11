import { FRAME_ELEMENTS, LINE_ELEMENTS } from '../../meta/cartesian.ts';
import type { ChartMeta } from '../../meta/types.ts';

export const meta: ChartMeta = {
  name: 'LineChart',
  slug: 'line-chart',
  status: 'experimental',
  since: '0.2.0',
  description:
    'One or more lines over a shared x axis (time, numbers or categories), on the cartesian frame: a dashed horizontal grid, tick labels and no axis lines. Each series has its own colour, dash array and marker shape. Renders on the server at a default width, then follows its container.',
  parts: [
    {
      name: 'LineChart',
      element: 'figure',
      className: 'nt-line-chart',
      description:
        '`role="group"`, labelled by the title and described by the description. Also has the frame\'s class, `nt-chart`. Extends native `<figure>` props.',
      props: [
        {
          name: 'data',
          type: 'readonly Datum[]',
          required: true,
          description: 'One object per x value.',
        },
        {
          name: 'x',
          type: 'keyof Datum',
          required: true,
          description:
            'The field that holds the x value: `Date`s make a time axis (UTC), numbers a linear one, strings categories in data order.',
        },
        {
          name: 'series',
          type: 'readonly { key: keyof Datum; label: string; color?: 1 | 2 | 3 | 4 | 5 }[]',
          required: true,
          description:
            "The lines, in order. `key` names a numeric field (`null` is a gap); `color` picks `--nt-chart-<n>`, by default the series' position. The dash array and marker come from the position.",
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
            '`Intl` options of the values and of the x values. Dates default to labels sized to the tick step, in UTC.',
        },
        {
          name: 'height',
          type: 'number',
          default: '240',
          description: 'Height of the plot with its x labels, in px. The width follows the container.',
        },
        {
          name: 'curve',
          type: "'linear' | 'monotone' | 'step'",
          default: "'monotone'",
          description: 'How the line joins the points. `monotone` is smooth and never overshoots a value.',
        },
      ],
      dataAttributes: [
        { name: 'data-x-scale', values: 'time | linear | band', description: 'The kind of x axis drawn.' },
        { name: 'data-curve', values: 'linear | monotone | step', description: 'The curve in use.' },
        {
          name: 'data-measured',
          values: 'present once the container is measured',
          description: 'Absent on the server and before the first `ResizeObserver` callback.',
        },
        { name: 'data-empty', values: 'present when no value is finite', description: 'Only the frame is drawn.' },
      ],
      elements: [...FRAME_ELEMENTS, ...LINE_ELEMENTS],
    },
  ],
};
