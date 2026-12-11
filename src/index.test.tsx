import { readFileSync } from 'node:fs';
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
