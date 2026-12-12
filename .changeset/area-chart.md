---
'@getnothing/charts': minor
---

Add AreaChart (`experimental`): one or more areas over a shared x axis on the cartesian frame, with LineChart's legend, keyboard data points, tooltip and "Show data" table. Each area fades from its series colour at 10 % at the top to nothing at the bottom, with a gradient id from `useId`, under a 1.5px edge. `stacked` puts each series on the ones before it with d3-shape's `stack`: the y axis follows the totals, a series toggled off stays in the stack so the others do not move, Up and Down follow the stack order, and the points' names, the tooltip and the table give each series' own value, not the running total. With more than one series (`patterns="auto"`), each area gets a fill pattern (solid, diagonal hatch, dots, cross-hatch, vertical lines) in its colour over the fade, at full strength under forced colours.
