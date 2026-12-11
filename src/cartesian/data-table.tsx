'use client';

import { Button } from '@getnothing/ui';
import { VISUALLY_HIDDEN_STYLE } from '@getnothing/ui/primitives';
import { useId, useState } from 'react';

export interface DataTableRow {
  /** The x value, formatted like the chart. */
  x: string;
  /** One formatted value per series, in series order: empty for a gap. */
  values: readonly string[];
}

export interface ChartDataTableProps {
  /** The table's caption: the chart's title. */
  caption: string;
  /** Header of the x column. */
  xHeader: string;
  /** One column per series, in series order. */
  columns: readonly string[];
  /** Built when the table opens, not before: a large series puts no cells in the DOM while it is closed. */
  rows: () => readonly DataTableRow[];
  /** The disclosure button's text. */
  label: string;
}

/**
 * The data table (ADR-022 §4): a "Show data" disclosure, a ui `Button` with `aria-expanded`, that renders a real
 * `table` of the same data, formatted the same way, with a caption, the x values as row headers and one column per
 * series. Closed by default.
 */
export function ChartDataTable({ caption, xHeader, columns, rows, label }: ChartDataTableProps) {
  const [open, setOpen] = useState(false);
  const tableId = `${useId()}-table`;
  return (
    <div className="nt-chart-data" data-state={open ? 'open' : 'closed'}>
      <Button
        variant="ghost"
        tone="neutral"
        size="sm"
        className="nt-chart-data-toggle"
        aria-expanded={open}
        aria-controls={open ? tableId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
      </Button>
      {open ? (
        <div className="nt-chart-table-scroll" id={tableId}>
          <table className="nt-chart-table">
            {/* The title shows right above: the caption names the table for assistive technology only. */}
            <caption className="nt-chart-table-caption" style={VISUALLY_HIDDEN_STYLE}>
              {caption}
            </caption>
            <thead>
              <tr>
                <th scope="col">{xHeader}</th>
                {columns.map((column, index) => (
                  <th key={index} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows().map((row, index) => (
                <tr key={index}>
                  <th scope="row">{row.x}</th>
                  {row.values.map((value, column) => (
                    <td key={column}>{value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
