# @getnothing/charts

## 0.1.0

### Minor Changes

- 6fc51f8: Add Sparkline (experimental), the first chart type: a word-sized trend with no axes that renders on the server, with no hooks and no `'use client'`. It is a `viewBox` SVG that stretches to its box, 100 % wide and 2rem tall unless `width` or `height` say otherwise, (`preserveAspectRatio="none"`) with a 1.5px non-scaling stroke, in a `line` or `area` variant (a 10 % to 0 % fill), with an optional last-point dot. It renders `role="img"`, named by its first, last, minimum and maximum values formatted with `Intl` (`locale`, `'en-US'` by default so the server and the browser agree, and `formatOptions`), after an optional `title`; `label` replaces that name. `null` and non-finite values are gaps. Its colour is ui's `--nt-chart-1`, or `--nt-chart-<series>` with `series`, and `CanvasText` in forced colours. The `@getnothing/ui` peer floor rises to 0.20.0, the first release with the chart colour tokens.
