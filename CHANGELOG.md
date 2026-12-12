# @getnothing/charts

## 0.4.0

### Minor Changes

- ed7ba76: Add AreaChart (`experimental`): one or more areas over a shared x axis on the cartesian frame, with LineChart's legend, keyboard data points, tooltip and "Show data" table. Each area fades from its series colour at 10 % at the top to nothing at the bottom, with a gradient id from `useId`, under a 1.5px edge. `stacked` puts each series on the ones before it with d3-shape's `stack`: the y axis follows the totals, a series toggled off stays in the stack so the others do not move, Up and Down follow the stack order, and the points' names, the tooltip and the table give each series' own value, not the running total. With more than one series (`patterns="auto"`), each area gets a fill pattern (solid, diagonal hatch, dots, cross-hatch, vertical lines) in its colour over the fade, at full strength under forced colours.

## 0.3.0

### Minor Changes

- 0dc4475: Add the interaction layer of ADR-022 §4 to LineChart, shared by the cartesian types to come (charts ADR-003). With more than one series, a legend of ui `Button`s with `aria-pressed` toggles series: one toggled off dims to 30 % and leaves the tooltip, the keyboard and the points' names, and the last visible one is `aria-disabled` with the reason as its description. The plot is one tab stop with ui's `RovingFocus`: Left and Right move along x, Home and End go to the first and last point, Up and Down move between series, and the arrow keys take the tooltip from a pointer resting on the plot; each point is named with its x value and every visible series' value ("March 2026: Revenue 1,200; Costs 800"), described by its series' label, and ringed with ui's focus tokens. Hover and focus open the same `aria-hidden` tooltip, ui's `Popper` on the Popover surface, which Escape hides wherever the focus is, with values right-aligned in tabular numbers; it exits in 50 ms from the motion tokens. "Show data" opens a real table with a caption, x values as row headers and one column per series. New props: `patterns` (`'auto'` by default: dash arrays and markers with more than one series; `'always'`, `'never'`) and `labels`, the chart's own words to translate. The drawing is no longer `aria-hidden`: only the named points reach assistive technology. Fills for Area, Bar and Donut (solid, diagonal hatch, dots, cross-hatch, vertical lines) are ready as SVG patterns with unique ids.

## 0.2.0

### Minor Changes

- 1aff878: Add LineChart (experimental) and the cartesian frame that Area and Bar will share. Its props are data-first: `data`, `x` (a field holding `Date`s for a UTC time axis, numbers for a linear one or strings for categories), `series` (`key`, `label`, optional `color` token 1–5), a required `title`, `description`, `locale` (`'en-US'` by default, so the server and the browser agree), `format` (`Intl` options of the values and the x values), `height` (240) and `curve` (`'linear' | 'monotone' | 'step'`, `monotone` by default); no d3 type is public. It renders a `figure` with `role="group"`, labelled by the title and described by the description. The frame has no axis or tick lines, a horizontal grid dashed `--nt-chart-grid-dash` in `--nt-border` at 50 %, and tick labels in `--nt-text-subtle` with tabular numbers that drop out before they come closer than 8px. It renders on the server at 640px and follows its container with `ResizeObserver` after hydration. Lines are 1.5px; each series has its own dash array and marker shape (`data-pattern`, `data-marker`), and forced colours draw every series in `CanvasText`. The plot is `aria-hidden` until the interaction layer names its points. The contract now lists the elements a part renders: their `nt-<slug>-*` or `nt-chart-*` classes and data attributes (charts ADR-002), Sparkline's included.

## 0.1.0

### Minor Changes

- 6fc51f8: Add Sparkline (experimental), the first chart type: a word-sized trend with no axes that renders on the server, with no hooks and no `'use client'`. It is a `viewBox` SVG that stretches to its box, 100 % wide and 2rem tall unless `width` or `height` say otherwise, (`preserveAspectRatio="none"`) with a 1.5px non-scaling stroke, in a `line` or `area` variant (a 10 % to 0 % fill), with an optional last-point dot. It renders `role="img"`, named by its first, last, minimum and maximum values formatted with `Intl` (`locale`, `'en-US'` by default so the server and the browser agree, and `formatOptions`), after an optional `title`; `label` replaces that name. `null` and non-finite values are gaps. Its colour is ui's `--nt-chart-1`, or `--nt-chart-<series>` with `series`, and `CanvasText` in forced colours. The `@getnothing/ui` peer floor rises to 0.20.0, the first release with the chart colour tokens.
