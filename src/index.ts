// Public entry of @getnothing/charts. Each chart type is exported here, by name, when it lands (ADR-022 §6:
// Sparkline, then Line, then Area, Bar and Donut). Named exports only: `export *` would hide names from the contract.
export { Sparkline } from './charts/sparkline/index.ts';
export type { SparklineProps, SparklineSeries, SparklineVariant } from './charts/sparkline/index.ts';
export { LineChart } from './charts/line-chart/index.ts';
export type {
  LineChartColor,
  LineChartCurve,
  LineChartFormat,
  LineChartLabels,
  LineChartPatterns,
  LineChartProps,
  LineChartSeries,
} from './charts/line-chart/index.ts';
export { AreaChart } from './charts/area-chart/index.ts';
export type {
  AreaChartColor,
  AreaChartCurve,
  AreaChartFormat,
  AreaChartLabels,
  AreaChartPatterns,
  AreaChartProps,
  AreaChartSeries,
} from './charts/area-chart/index.ts';
export { BarChart } from './charts/bar-chart/index.ts';
export type {
  BarChartColor,
  BarChartFormat,
  BarChartLabels,
  BarChartOrientation,
  BarChartPatterns,
  BarChartProps,
  BarChartSeries,
} from './charts/bar-chart/index.ts';
