import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react';

import * as entry from './index.ts';

describe('package entry', () => {
  it('exports only names the contract snapshot lists', () => {
    const contract = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'contract.json'), 'utf8')) as {
      package: string;
      entries: Record<string, { kind: string }>;
    };
    const listed = Object.keys(contract.entries)
      .filter((key) => key.startsWith('export '))
      .map((key) => key.slice(`export ${contract.package}#`.length));
    expect(Object.keys(entry).filter((name) => !listed.includes(name))).toEqual([]);
  });
});

describe('engine types (ADR-022 §1)', () => {
  it('never appear in a chart module or the frame: d3 is imported for values only', () => {
    const files = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' }).filter(
      (file) => /^(charts|cartesian)\b.*\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file),
    );
    expect(files.length).toBeGreaterThan(0);
    const leaking = files.filter((file) =>
      /import\s+type\b[^;]*from\s+['"]d3-|import\s*\{[^}]*\btype\s[^}]*\}\s*from\s+['"]d3-|\bd3[A-Z]\w*\./.test(
        readFileSync(join(import.meta.dirname, file), 'utf8'),
      ),
    );
    expect(leaking).toEqual([]);
  });
});

describe('test environment', () => {
  it('renders SVG in jsdom and queries it by role, with the jest-dom matchers', () => {
    render(
      <svg role="img" aria-label="Revenue, 3 values, from 1 to 3">
        <path d="M0 0L1 1" />
      </svg>,
    );
    expect(screen.getByRole('img', { name: 'Revenue, 3 values, from 1 to 3' })).toBeInTheDocument();
  });
});
