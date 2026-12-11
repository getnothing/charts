# @getnothing/charts

## 0.2.0

### Minor Changes

- 1aff878: Add LineChart (experimental) and the cartesian frame that Area and Bar will share. Its props are data-first: `data`, `x` (a field holding `Date`s for a UTC time axis, numbers for a linear one or strings for categories), `series` (`key`, `label`, optional `color` token 1–5), a required `title`, `description`, `locale` (`'en-US'` by default, so the server and the browser agree), `format` (`Intl` options of the values and the x values), `height` (240) and `curve` (`'linear' | 'monotone' | 'step'`, `monotone` by default); no d3 type is public. It renders a `figure` with `role="group"`, labelled by the title and described by the description. The frame has no axis or tick lines, a horizontal grid dashed `--nt-chart-grid-dash` in `--nt-border` at 50 %, and tick labels in `--nt-text-subtle` with tabular numbers that drop out before they come closer than 8px. It renders on the server at 640px and follows its container with `ResizeObserver` after hydration. Lines are 1.5px; each series has its own dash array and marker shape (`data-pattern`, `data-marker`), and forced colours draw every series in `CanvasText`. The plot is `aria-hidden` until the interaction layer names its points. The contract now lists the elements a part renders: their `nt-<slug>-*` or `nt-chart-*` classes and data attributes (charts ADR-002), Sparkline's included.

## 0.1.0

### Minor Changes

- 6fc51f8: Add Sparkline (experimental), the first chart type: a word-sized trend with no axes that renders on the server, with no hooks and no `'use client'`. It is a `viewBox` SVG that stretches to its box, 100 % wide and 2rem tall unless `width` or `height` say otherwise, (`preserveAspectRatio="none"`) with a 1.5px non-scaling stroke, in a `line` or `area` variant (a 10 % to 0 % fill), with an optional last-point dot. It renders `role="img"`, named by its first, last, minimum and maximum values formatted with `Intl` (`locale`, `'en-US'` by default so the server and the browser agree, and `formatOptions`), after an optional `title`; `label` replaces that name. `null` and non-finite values are gaps. Its colour is ui's `--nt-chart-1`, or `--nt-chart-<series>` with `series`, and `CanvasText` in forced colours. The `@getnothing/ui` peer floor rises to 0.20.0, the first release with the chart colour tokens.
