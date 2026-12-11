// Type-only import: charts never depends on @getnothing/docs; the Pages workflow builds the site with it.
import type { DocsConfig } from '@getnothing/docs';

export default {
  project: 'charts',
  title: 'nothing charts',
  tagline: 'Accessible charts for nothing ui, drawn as plain SVG: patterns, keyboard data points and a data table.',
  repo: 'getnothing/charts',
  version: { from: 'package.json' },
  contentDir: 'docs/site',
  home: {
    install: 'pnpm add @getnothing/charts @getnothing/ui',
    actions: [
      { label: 'Get started', href: '/getting-started/' },
      { label: 'Accessibility', href: '/accessibility/', variant: 'secondary' },
    ],
    features: [
      {
        title: 'Our own SVG',
        description:
          'd3-scale and d3-shape compute ticks and paths; the markup, classes and props are ours. No chart engine enters the public API.',
        icon: 'chart-line',
      },
      {
        title: 'Never colour alone',
        description:
          'With more than one series, every series gets a pattern, a dash or a marker by default, and forced colours keep them apart.',
        icon: 'swatches',
      },
      {
        title: 'Keyboard data points',
        description:
          'The plot is one tab stop: arrow keys move along x and across series, and each point is named with every visible value.',
        icon: 'keyboard',
      },
      {
        title: 'A real table',
        description:
          'A "Show data" disclosure renders the same data as a table with a caption and row headers, formatted the same way.',
        icon: 'table',
      },
      {
        title: 'Themed by nothing ui',
        description:
          "Series colours come from ui's tokens, generated per theme and gated for contrast and colour-vision distance.",
        icon: 'palette',
      },
      {
        title: 'Server-rendered sparklines',
        description:
          'A Sparkline is a viewBox SVG with no JavaScript. Charts with axes render on the server and measure themselves after hydration.',
        icon: 'lightning',
      },
    ],
    specs: [
      { label: 'Planned chart types', value: '5' },
      { label: 'Runtime dependencies', value: '2' },
      { label: 'Peer dependencies', value: 'React 19, nothing ui' },
      { label: 'Cascade layer', value: 'nothing.charts' },
      { label: 'Status', value: 'In development' },
      { label: 'Licence', value: 'MIT' },
    ],
  },
  nav: [
    { label: 'Docs', href: '/getting-started/' },
    { label: 'Releases', href: 'https://github.com/getnothing/charts/releases' },
  ],
} satisfies DocsConfig;
