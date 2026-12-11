import type { ChartMeta } from '../../meta/types.ts';

export const meta: ChartMeta = {
  name: 'Sparkline',
  slug: 'sparkline',
  status: 'experimental',
  since: '0.1.0',
  description:
    'A word-sized trend with no axes: a stretching viewBox SVG with a non-scaling stroke, named by a summary of its values. A server component: no hooks and no JavaScript in the browser.',
  parts: [
    {
      name: 'Sparkline',
      element: 'svg',
      className: 'nt-sparkline',
      description:
        '`role="img"`, named by its first, last, minimum and maximum values formatted with `Intl`. The line is `.nt-sparkline-line`, the fill `.nt-sparkline-area` and the last-point dot `.nt-sparkline-dot`. Extends native `<svg>` props.',
      props: [
        {
          name: 'data',
          type: 'readonly (number | null)[]',
          required: true,
          description:
            'The values, in order. `null` and non-finite values are gaps: the line breaks and the summary skips them.',
        },
        {
          name: 'variant',
          type: "'line' | 'area'",
          default: "'line'",
          description: '`area` also fills under the line, from the series colour at 10 % down to 0 %.',
        },
        {
          name: 'dot',
          type: 'boolean',
          default: 'false',
          description: 'Marks the last value with a dot. A single value always shows its dot.',
        },
        {
          name: 'series',
          type: '1 | 2 | 3 | 4 | 5',
          default: '1',
          description: 'The colour token that draws it, `--nt-chart-<series>`. `color` in CSS overrides it.',
        },
        {
          name: 'title',
          type: 'string',
          description: 'What the values measure, e.g. "Revenue": it starts the generated accessible name.',
        },
        {
          name: 'label',
          type: 'string',
          description: 'Replaces the generated accessible name: to translate it, or to say what matters in the trend.',
        },
        {
          name: 'locale',
          type: 'string | readonly string[]',
          default: "'en-US'",
          description:
            'Locale of the numbers in the generated name, as `Intl.NumberFormat` takes it; the words stay English. A fixed default, so the server and the browser agree.',
        },
        {
          name: 'formatOptions',
          type: 'Intl.NumberFormatOptions',
          description: 'Options of the numbers in the generated name, e.g. `{ style: "percent" }`.',
        },
      ],
      dataAttributes: [
        { name: 'data-variant', values: 'line | area', description: 'The variant drawn.' },
        { name: 'data-series', values: '1 | 2 | 3 | 4 | 5', description: 'The series colour token in use.' },
        {
          name: 'data-dot',
          values: 'present when the last-point dot shows',
          description: 'Widens the inset for the dot.',
        },
        { name: 'data-empty', values: 'present when no value is finite', description: 'Nothing is drawn.' },
      ],
      elements: [
        {
          className: 'nt-sparkline-area',
          element: 'path',
          description: 'The fill under the line, with the `area` variant: the series colour at 10 % fading to 0 %.',
        },
        { className: 'nt-sparkline-line', element: 'path', description: 'The line, with a non-scaling stroke.' },
        { className: 'nt-sparkline-dot', element: 'path', description: 'The last-point dot.' },
      ],
    },
  ],
};
