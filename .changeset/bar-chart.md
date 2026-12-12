---
'@getnothing/charts': minor
---

Add BarChart (`experimental`): one or more series of bars over categories (strings, numbers or dates), side by side or `stacked`, upright or with `orientation="horizontal"`, with LineChart's legend, keyboard data points, tooltip and "Show data" table. Bars grow from zero and are rounded by `--nt-chart-bar-radius` at that end only; in a stack, only the outermost bar on each side of zero is. Negative values grow the other way, stack apart from the positive ones, and bring a line at zero. Horizontal bars swap the keyboard axes: Up and Down move along the categories, Left and Right between series; on a stack, the keys between series follow the drawing. With more than one series (`patterns="auto"`), each series gets a fill pattern, centred on narrow bars so its marks always show.

AreaChart: with `stacked` and negative values, Up and Down now follow the stack as it is drawn.
