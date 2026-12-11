import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { ChartMeta } from '../../src/meta/types.ts';
import {
  CONTRACT_FILE,
  ROOT,
  type Changeset,
  type Contract,
  type ContractEntry,
  type ContractSources,
  buildContract,
  checkContract,
  entryExports,
  nextVersion,
  parseChangeset,
  readSources,
  renderContract,
  validateSources,
} from './contract.ts';

const deprecation = { since: '0.11.0', removeIn: '0.12.0', reason: 'Renamed.' };

function contract(entries: Record<string, ContractEntry>): Contract {
  return { $comment: '', package: '@getnothing/charts', entries };
}

const base = contract({
  'chart line': { kind: 'chart', status: 'stable' },
  'part line/LineChart': { kind: 'part', status: 'stable', parent: 'chart line' },
  'prop line/LineChart.patterns': {
    kind: 'prop',
    status: 'stable',
    parent: 'part line/LineChart',
    detail: { type: "'auto' | 'always'", required: false },
  },
  'data line/LineChart[data-state]': { kind: 'data', status: 'stable', parent: 'part line/LineChart' },
  'data-value line/LineChart[data-state=loading]': {
    kind: 'data-value',
    status: 'stable',
    parent: 'data line/LineChart[data-state]',
  },
  'token --nt-chart-line-width': { kind: 'token', status: 'stable' },
  'token --nt-chart-stroke-width': {
    kind: 'token',
    status: 'stable',
    deprecated: { ...deprecation, replacement: '--nt-chart-line-width' },
  },
  'chart sparkline': { kind: 'chart', status: 'experimental' },
  'part sparkline/Sparkline': { kind: 'part', status: 'experimental', parent: 'chart sparkline' },
});

function without(...keys: string[]): Contract {
  return contract(Object.fromEntries(Object.entries(base.entries).filter(([key]) => !keys.includes(key))));
}

function changeset(bump: Changeset['bump'], body: string): Changeset {
  return { file: '.changeset/test.md', bump, body };
}

const breaking = (bump: Changeset['bump'] = 'minor'): Changeset =>
  changeset(bump, '**Breaking:** removed things.\n\nMigration:\n\n- use the other thing');

describe('parseChangeset', () => {
  it('reads the bump of the package, quoted or not, and the summary', () => {
    const name = '@getnothing/charts';
    expect(parseChangeset('a.md', `---\n'${name}': minor\n---\n\nAdd Sparkline\n`, name)).toEqual({
      file: 'a.md',
      bump: 'minor',
      body: 'Add Sparkline',
    });
    expect(parseChangeset('b.md', `---\n"${name}": major\n---\nx`, name)?.bump).toBe('major');
    expect(parseChangeset('c.md', "---\n'@getnothing/ui': patch\n---\nx", name)).toBeUndefined();
  });
});

describe('nextVersion', () => {
  it('follows the Changesets rules, a minor in 0.x moving the minor', () => {
    expect(nextVersion('0.0.0', [changeset('minor', '')])).toBe('0.1.0');
    expect(nextVersion('0.11.2', [changeset('patch', '')])).toBe('0.11.3');
    expect(nextVersion('0.11.2', [changeset('patch', ''), changeset('minor', '')])).toBe('0.12.0');
    expect(nextVersion('1.4.0', [changeset('major', '')])).toBe('2.0.0');
  });
});

describe('checkContract (ui ADR-020 §7, ADR-022 §1)', () => {
  const check = (head: Contract, changesets: Changeset[] = [], version = '0.11.2') =>
    checkContract({ base, head, changesets, version });

  it('passes when nothing public changed', () => {
    expect(check(base).errors).toEqual([]);
  });

  it('requires a new chart type to start experimental', () => {
    const head = (status: ContractEntry['status']) =>
      contract({ ...base.entries, 'chart donut': { kind: 'chart', status } });
    expect(check(head('stable')).errors.join('\n')).toMatch(/start `experimental`[\s\S]*chart donut \(stable\)/);
    expect(check(head('experimental')).errors).toEqual([]);
  });

  it('fails when a token is removed without a breaking changeset', () => {
    const result = check(without('token --nt-chart-stroke-width'), [changeset('minor', 'Remove a token.')]);
    expect(result.errors.join('\n')).toMatch(/without a `minor` changeset marked `\*\*Breaking:\*\*`/);
    expect(result.removed).toEqual(['token --nt-chart-stroke-width']);
  });

  it('reports a removed part, not its children', () => {
    const head = without(
      'part line/LineChart',
      'prop line/LineChart.patterns',
      'data line/LineChart[data-state]',
      'data-value line/LineChart[data-state=loading]',
    );
    const result = check(head);
    expect(result.removed).toEqual(['part line/LineChart']);
    expect(result.errors.join('\n')).toMatch(/\*\*Breaking:\*\*/);
  });

  it('refuses to remove a stable entry that was never deprecated, even with a breaking changeset', () => {
    const result = check(without('token --nt-chart-line-width'), [breaking()]);
    expect(result.errors.join('\n')).toMatch(/without a deprecation window[\s\S]*token --nt-chart-line-width/);
  });

  it('removes a deprecated token once its removeIn is reached, with a breaking minor in 0.x', () => {
    expect(check(without('token --nt-chart-stroke-width'), [breaking()]).errors).toEqual([]);
  });

  it('refuses a removal before removeIn', () => {
    const result = check(without('token --nt-chart-stroke-width'), [breaking('patch')]);
    expect(result.errors.join('\n')).toMatch(/deprecated until 0\.12\.0; this change releases 0\.11\.3/);
  });

  it('requires a major from 1.0', () => {
    const head = without('token --nt-chart-stroke-width');
    const later = { ...deprecation, since: '1.2.0', removeIn: '2.0.0' };
    const old = contract({
      ...base.entries,
      'token --nt-chart-stroke-width': { ...base.entries['token --nt-chart-stroke-width']!, deprecated: later },
    });
    const run = (bump: Changeset['bump']) =>
      checkContract({ base: old, head, changesets: [breaking(bump)], version: '1.3.0' }).errors;
    expect(run('minor').join('\n')).toMatch(/`major` changeset/);
    expect(run('major')).toEqual([]);
  });

  it('lets a data-* value go without a deprecation (it cannot be aliased), with a breaking changeset', () => {
    const head = without('data-value line/LineChart[data-state=loading]');
    expect(check(head).errors).not.toEqual([]);
    expect(check(head, [breaking()]).errors).toEqual([]);
  });

  it('lets experimental charts break, with a notice asking for the Breaking line', () => {
    const result = check(without('chart sparkline', 'part sparkline/Sparkline'));
    expect(result.errors).toEqual([]);
    expect(result.notices).toEqual([
      'chart sparkline: experimental entry removed — the changeset should say so in a `**Breaking:**` line',
    ]);
  });

  it('treats a stable chart going back to experimental as breaking', () => {
    const head = contract(
      Object.fromEntries(
        Object.entries(base.entries).map(([key, entry]) => [
          key,
          entry.status === 'stable' && key.includes('line') ? { ...entry, status: 'experimental' as const } : entry,
        ]),
      ),
    );
    const result = check(head);
    expect(result.errors.join('\n')).toMatch(/chart line: status "stable" → "experimental"/);
    expect(result.errors.join('\n')).not.toMatch(/LineChart/);
    expect(check(head, [breaking()]).errors).toEqual([]);
  });

  it('ties a new deprecation to the release that ships it, with the minimum window', () => {
    const deprecate = (value: typeof deprecation): Contract =>
      contract({
        ...base.entries,
        'token --nt-chart-line-width': { ...base.entries['token --nt-chart-line-width']!, deprecated: value },
      });
    const minor = changeset('minor', '**Deprecated:** `--nt-chart-line-width`.\n\nMigration:\n\n- nothing yet');
    expect(check(deprecate({ ...deprecation }), [minor]).errors.join('\n')).toMatch(
      /`since` is 0\.11\.0, but this change releases 0\.12\.0/,
    );
    expect(
      check(deprecate({ ...deprecation, since: '0.12.0', removeIn: '0.12.1' }), [minor]).errors.join('\n'),
    ).toMatch(/`removeIn` is 0\.12\.1, the earliest allowed is 0\.13\.0/);
    expect(check(deprecate({ ...deprecation, since: '0.12.0', removeIn: '0.13.0' }), [minor]).errors).toEqual([]);
    expect(check(deprecate({ ...deprecation, since: '0.12.0', removeIn: '0.13.0' })).errors.join('\n')).toMatch(
      /marked `\*\*Deprecated:\*\*`/,
    );
  });

  it('refuses to shorten a shipped deprecation', () => {
    const head = contract({
      ...base.entries,
      'token --nt-chart-stroke-width': {
        ...base.entries['token --nt-chart-stroke-width']!,
        deprecated: { ...deprecation, removeIn: '0.11.5' },
      },
    });
    expect(check(head).errors.join('\n')).toMatch(/may only push `removeIn` \(0\.12\.0\) later/);
  });

  it('treats a prop made required as breaking, other detail changes as notices', () => {
    const detail = (value: Record<string, string | boolean>): Contract =>
      contract({
        ...base.entries,
        'prop line/LineChart.patterns': { ...base.entries['prop line/LineChart.patterns']!, detail: value },
      });
    expect(check(detail({ type: "'auto' | 'always'", required: true })).errors.join('\n')).toMatch(
      /required false → true/,
    );
    const widened = check(detail({ type: "'auto' | 'always' | 'never'", required: false }));
    expect(widened.errors).toEqual([]);
    expect(widened.notices).toHaveLength(1);
  });

  it('requires a Migration list in marked changesets', () => {
    expect(check(base, [changeset('minor', '**Breaking:** something.')]).errors.join('\n')).toMatch(
      /needs a `Migration:` list/,
    );
  });
});

describe('entryExports', () => {
  it('reads values and types with the folder they come from', () => {
    const names = entryExports(
      [
        "export { Sparkline } from './charts/sparkline/index.ts';",
        "export type { SparklineProps, SparklineData as Data } from './charts/sparkline/index.ts';",
        'export const VERSION = 1;',
      ].join('\n'),
    );
    expect([...names]).toEqual([
      ['Sparkline', 'charts/sparkline'],
      ['SparklineProps', 'charts/sparkline'],
      ['Data', 'charts/sparkline'],
      ['VERSION', ''],
    ]);
  });

  it('refuses export *, which would hide names from the contract', () => {
    expect(() => entryExports("export * from './charts/sparkline/index.ts';")).toThrow(/export \*/);
  });
});

const sparkline: ChartMeta = {
  name: 'Sparkline',
  slug: 'sparkline',
  status: 'experimental',
  since: '0.1.0',
  description: 'A word-sized line.',
  parts: [
    {
      name: 'Sparkline',
      element: 'svg',
      className: 'nt-sparkline',
      description: 'The chart.',
      props: [{ name: 'data', type: 'readonly number[]', required: true, description: 'Values.' }],
      dataAttributes: [
        { name: 'data-trend', values: 'up | down | flat', description: 'Direction.' },
        { name: 'data-empty', values: 'present when there is no data', description: 'Empty.' },
      ],
    },
  ],
};

const fixture = (overrides: Partial<ContractSources> = {}): ContractSources => ({
  manifest: { name: '@getnothing/charts', version: '0.0.0', exports: { '.': {}, './charts.css': '' } },
  metas: [sparkline],
  tokens: [{ name: '--nt-chart-stroke-width', value: '1.5px', description: 'Width.', status: 'experimental' }],
  layer: 'nothing.charts',
  index:
    "export { Sparkline } from './charts/sparkline/index.ts';\nexport type { SparklineProps } from './charts/sparkline/index.ts';",
  ...overrides,
});

describe('buildContract', () => {
  it('lists every public name with its status and parent', () => {
    const { entries } = buildContract(fixture());
    expect(Object.keys(entries)).toEqual([
      'chart sparkline',
      'class sparkline/Sparkline .nt-sparkline',
      'data sparkline/Sparkline[data-empty]',
      'data sparkline/Sparkline[data-trend]',
      'data-value sparkline/Sparkline[data-trend=down]',
      'data-value sparkline/Sparkline[data-trend=flat]',
      'data-value sparkline/Sparkline[data-trend=up]',
      'export @getnothing/charts#Sparkline',
      'export @getnothing/charts#SparklineProps',
      'layer nothing.charts',
      'part sparkline/Sparkline',
      'prop sparkline/Sparkline.data',
      'subpath .',
      'subpath ./charts.css',
      'token --nt-chart-stroke-width',
    ]);
    expect(entries['export @getnothing/charts#Sparkline']).toEqual({
      kind: 'export',
      status: 'experimental',
      parent: 'part sparkline/Sparkline',
    });
    expect(entries['export @getnothing/charts#SparklineProps']).toMatchObject({ parent: 'chart sparkline' });
    expect(entries['prop sparkline/Sparkline.data']?.detail).toEqual({ type: 'readonly number[]', required: true });
  });

  it('refuses invalid sources, with every problem', () => {
    const broken: ChartMeta = {
      ...sparkline,
      status: 'deprecated',
      parts: [{ ...sparkline.parts[0]!, className: 'nt-spark', name: 'Spark' }],
    };
    const problems = validateSources(fixture({ metas: [broken] }));
    expect(problems).toEqual([
      "charts/sparkline: `status: 'deprecated'` and a `deprecated` field go together",
      'charts/sparkline/Spark: not exported from src/index.ts',
      'charts/sparkline/Spark: className "nt-spark" must be nt-sparkline or nt-sparkline-<part>',
    ]);
    expect(() => buildContract(fixture({ metas: [broken] }))).toThrow(/invalid sources/);
  });

  it('lists the elements of a part: their class under the part, their data attributes under the class', () => {
    const withElements: ChartMeta = {
      ...sparkline,
      parts: [
        {
          ...sparkline.parts[0]!,
          elements: [
            { className: 'nt-sparkline-line', element: 'path', description: 'Line.' },
            {
              className: 'nt-chart-series',
              element: 'g',
              description: 'Series.',
              dataAttributes: [{ name: 'data-pattern', values: 'solid | dashed', description: 'Dash.' }],
            },
          ],
        },
      ],
    };
    const { entries } = buildContract(fixture({ metas: [withElements] }));
    expect(entries['class sparkline/Sparkline .nt-sparkline-line']).toEqual({
      kind: 'class',
      status: 'experimental',
      parent: 'part sparkline/Sparkline',
    });
    expect(entries['data sparkline/Sparkline .nt-chart-series[data-pattern]']).toMatchObject({
      parent: 'class sparkline/Sparkline .nt-chart-series',
    });
    expect(entries['data-value sparkline/Sparkline .nt-chart-series[data-pattern=dashed]']).toMatchObject({
      parent: 'data sparkline/Sparkline .nt-chart-series[data-pattern]',
    });
  });

  it('refuses element classes outside the chart and the frame, twice-listed ones and bad attributes', () => {
    const element = { element: 'g', description: 'An element.' };
    const broken: ChartMeta = {
      ...sparkline,
      parts: [
        {
          ...sparkline.parts[0]!,
          elements: [
            { ...element, className: 'nt-sparkline' },
            { ...element, className: 'nt-bar-chart-bar' },
            { ...element, className: 'nt-chart-grid' },
            {
              ...element,
              className: 'nt-chart-grid',
              dataAttributes: [{ name: 'axis', values: 'x', description: '' }],
            },
          ],
        },
      ],
    };
    expect(validateSources(fixture({ metas: [broken] }))).toEqual([
      "charts/sparkline/Sparkline .nt-sparkline: the part's own class is not an element",
      'charts/sparkline/Sparkline .nt-bar-chart-bar: an element class must be nt-sparkline-<name> or nt-chart-<name>',
      'charts/sparkline/Sparkline .nt-chart-grid: listed twice',
      'charts/sparkline/Sparkline .nt-chart-grid[axis]: must start with data-',
    ]);
  });

  it('checks deprecation fields', () => {
    const tokens = [
      {
        name: '--nt-chart-stroke-width',
        value: '1.5px',
        description: 'Width.',
        status: 'deprecated' as const,
        deprecated: { since: '0.2.0', removeIn: '0.2.1', reason: '', replacement: '--nt-chart-nope' },
      },
    ];
    expect(validateSources(fixture({ tokens }))).toEqual([
      'token --nt-chart-stroke-width: `deprecated.removeIn` (0.2.1) must be 0.3.0 or later, for `since` 0.2.0',
      'token --nt-chart-stroke-width: `deprecated.reason` must be a non-empty string',
      'token --nt-chart-stroke-width: `deprecated.replacement` "--nt-chart-nope" does not exist',
    ]);
  });
});

describe('contract snapshot (real sources)', () => {
  it('is committed and up to date', async () => {
    const committed = await readFile(join(ROOT, CONTRACT_FILE), 'utf8');
    expect(renderContract(buildContract(await readSources()))).toBe(committed);
  });

  it('covers the layer, the geometry tokens and the subpaths', async () => {
    const { entries } = buildContract(await readSources());
    expect(entries['layer nothing.charts']).toEqual({ kind: 'layer', status: 'stable' });
    expect(entries['token --nt-chart-grid-dash']).toEqual({ kind: 'token', status: 'experimental' });
    expect(entries['subpath ./charts.css']).toBeDefined();
  });
});
