import { cx } from '@getnothing/ui';
import { useId } from 'react';
import type { ComponentProps, ReactNode, Ref } from 'react';

import type { FrameLayout } from './layout.ts';
import { TICK_GAP } from './ticks.ts';

export interface CartesianFrameProps extends Omit<
  ComponentProps<'figure'>,
  'children' | 'title' | 'role' | 'aria-labelledby' | 'aria-describedby'
> {
  title: string;
  description?: string | undefined;
  layout: FrameLayout;
  /** Put on the element whose width the chart follows. */
  plotRef: Ref<HTMLDivElement>;
  /** The marks, drawn over the grid and the ticks, then the interaction layer. */
  children: ReactNode;
  /** The legend, between the header and the plot. */
  legend?: ReactNode;
  /** Over the plot, in HTML: the tooltip. */
  overlay?: ReactNode;
  /** Under the plot: the data table. */
  footer?: ReactNode;
}

/** Half a pixel off the integer grid: a 1px line on whole pixels, not blurred across two. */
const crisp = (value: number): number => Math.round(value) + 0.5;

/**
 * The frame every chart with axes shares (ADR-022 §2 and §5): a `figure` with `role="group"`, named by its title and
 * described by its description, around an SVG with a dashed grid and tick labels, and no axis or tick lines. The grid
 * marks the value axis: horizontal lines, or vertical ones when the values run across the plot (horizontal bars).
 */
export function CartesianFrame({
  title,
  description,
  layout,
  plotRef,
  children,
  legend,
  overlay,
  footer,
  className,
  ...props
}: CartesianFrameProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const { width, height, plot, xTicks, yTicks } = layout;
  const vertical = layout.grid?.axis === 'x';
  const lines = layout.grid?.lines ?? yTicks.map((tick) => tick.position);

  return (
    <figure
      role="group"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className={cx('nt-chart', className)}
      data-x-scale={layout.xKind}
      {...props}
    >
      <figcaption className="nt-chart-header">
        <span className="nt-chart-title" id={titleId}>
          {title}
        </span>
        {description ? (
          <span className="nt-chart-description" id={descriptionId}>
            {description}
          </span>
        ) : null}
      </figcaption>
      {legend}
      <div className="nt-chart-plot" ref={plotRef}>
        {/* No role of its own: only the named data points inside reach assistive technology; the rest is aria-hidden. */}
        <svg
          className="nt-chart-svg"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="none"
          focusable="false"
        >
          <g className="nt-chart-grid" aria-hidden="true">
            {lines.map((position) =>
              vertical ? (
                <line
                  key={position}
                  className="nt-chart-grid-line"
                  x1={crisp(position)}
                  x2={crisp(position)}
                  y1={plot.top}
                  y2={plot.bottom}
                />
              ) : (
                <line
                  key={position}
                  className="nt-chart-grid-line"
                  x1={plot.left}
                  x2={plot.right}
                  y1={crisp(position)}
                  y2={crisp(position)}
                />
              ),
            )}
          </g>
          <g className="nt-chart-axis" data-axis="y" aria-hidden="true">
            {yTicks.map((tick) => (
              <text
                key={tick.position}
                className="nt-chart-tick"
                x={plot.left - TICK_GAP}
                y={tick.position}
                dy="0.32em"
              >
                {tick.label}
              </text>
            ))}
          </g>
          <g className="nt-chart-axis" data-axis="x" aria-hidden="true">
            {xTicks.map((tick) => (
              <text
                key={tick.position}
                className="nt-chart-tick"
                x={tick.position}
                y={plot.bottom + TICK_GAP}
                dy="0.71em"
              >
                {tick.label}
              </text>
            ))}
          </g>
          {children}
        </svg>
        {overlay}
      </div>
      {footer}
    </figure>
  );
}
