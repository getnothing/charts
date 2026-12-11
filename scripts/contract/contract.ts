// The contract snapshot of @getnothing/charts (ADR-001, after ui's ADR-020): every public name of the package, from
// its sources of truth, and the rules that compare it with the base branch's snapshot against the pending changesets.
// The comparison rules are ui's (registry/src/generate/contract.ts) plus one of our own: a new chart type starts
// experimental (ADR-022 §1). The reusable step in getnothing/config that ADR-020 plans will replace this copy.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { LAYER, TOKENS } from '../../src/meta/package.ts';
import type { ChartMeta, ChartStatus, DataAttributeMeta, Deprecation, TokenMeta } from '../../src/meta/types.ts';

export const ROOT = join(import.meta.dirname, '..', '..');
export const CONTRACT_FILE = 'contract.json';

export type ContractKind =
  | 'export'
  | 'chart'
  | 'part'
  | 'prop'
  | 'data'
  | 'data-value'
  | 'class'
  | 'token'
  | 'layer'
  | 'subpath';

export interface ContractEntry {
  kind: ContractKind;
  /** Experimental entries are outside the policy (ui ADR-020 §2). */
  status: ChartStatus;
  /** The entry this one belongs to (a prop's part, a part's chart…): a deprecation there covers this one. */
  parent?: string;
  /** Values whose change can break: a prop's type, default and required flag. */
  detail?: Record<string, string | boolean>;
  deprecated?: Deprecation;
}

export interface Contract {
  $comment: string;
  package: string;
  /** `<kind> <name>` → entry, sorted by id so the diff of the file reads like a changelog. */
  entries: Record<string, ContractEntry>;
}

export interface Manifest {
  name: string;
  version: string;
  exports: Record<string, unknown>;
}

export interface ContractSources {
  manifest: Manifest;
  metas: ChartMeta[];
  tokens: readonly TokenMeta[];
  layer: string;
  /** Source of `src/index.ts`. */
  index: string;
}

/**
 * Kinds that have a `deprecated` field in a source of truth: removing one that was never deprecated is refused. A part
 * class has none, so renaming it is breaking only, like a data value.
 */
const DEPRECATABLE = new Set<ContractKind>(['chart', 'part', 'prop', 'data', 'token']);
/** `a | b | c`: a closed list of values. Anything else (`present when focused`) is a presence attribute. */
const VALUE_LIST = /^[a-z0-9-]+(?:\s*\|\s*[a-z0-9-]+)*$/;
const SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

const id = (kind: ContractKind, name: string): string => `${kind} ${name}`;

/* -------------------------------------------------------------------------------------------------
 * Versions
 * -----------------------------------------------------------------------------------------------*/

export function compareVersions(a: string, b: string): number {
  const parse = (version: string): number[] => (version.split(/[-+]/)[0] ?? version).split('.').map(Number);
  const [left, right] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) {
    const delta = (left[i] ?? 0) - (right[i] ?? 0);
    if (delta !== 0) return delta;
  }
  return 0;
}

/** The first version allowed to remove something deprecated in `since`: the next minor in 0.x, else the next major. */
export function earliestRemoval(since: string): string {
  const [major = 0, minor = 0] = (since.split(/[-+]/)[0] ?? since).split('.').map(Number);
  return major === 0 ? `0.${minor + 1}.0` : `${major + 1}.0.0`;
}

/* -------------------------------------------------------------------------------------------------
 * Sources
 * -----------------------------------------------------------------------------------------------*/

/**
 * Names exported by `src/index.ts`, values and types alike, with the folder they come from (`charts/sparkline`).
 * Named exports only: `export *` hides names from the contract, so it is refused.
 */
export function entryExports(source: string): Map<string, string> {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  if (/export\s+(?:type\s+)?\*/.test(code))
    throw new Error('src/index.ts: `export *` is not allowed, export each public name explicitly');
  const names = new Map<string, string>();
  const from = (specifier: string | undefined): string =>
    specifier ? specifier.replace(/^\.\//, '').replace(/\/[^/]+$/, '') : '';
  for (const match of code.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}(?:\s*from\s*['"]([^'"]+)['"])?/g)) {
    for (const entry of (match[1] ?? '').split(',')) {
      const name = entry
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)
        .at(-1);
      if (name) names.set(name, from(match[2]));
    }
  }
  for (const match of code.matchAll(
    /export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/g,
  )) {
    if (match[1]) names.set(match[1], '');
  }
  return names;
}

function checkDeprecation(deprecation: Deprecation | undefined, where: string, known: string[], problems: string[]) {
  if (!deprecation) return;
  const { since, removeIn, replacement, reason } = deprecation;
  const semver = /^\d+\.\d+\.\d+$/;
  if (!semver.test(since) || !semver.test(removeIn)) {
    problems.push(`${where}: \`deprecated.since\` and \`deprecated.removeIn\` must be X.Y.Z versions`);
  } else if (compareVersions(removeIn, earliestRemoval(since)) < 0) {
    problems.push(
      `${where}: \`deprecated.removeIn\` (${removeIn}) must be ${earliestRemoval(since)} or later, for \`since\` ${since}`,
    );
  }
  if (typeof reason !== 'string' || reason.trim() === '')
    problems.push(`${where}: \`deprecated.reason\` must be a non-empty string`);
  if (replacement !== undefined && !known.includes(replacement))
    problems.push(`${where}: \`deprecated.replacement\` "${replacement}" does not exist`);
}

function checkAttributes(attributes: DataAttributeMeta[] | undefined, at: string, problems: string[]) {
  const names = (attributes ?? []).map((attribute) => attribute.name);
  for (const attribute of attributes ?? []) {
    if (!attribute.name.startsWith('data-')) problems.push(`${at}[${attribute.name}]: must start with data-`);
    checkDeprecation(
      attribute.deprecated,
      `${at}[${attribute.name}]`,
      names.filter((name) => name !== attribute.name),
      problems,
    );
  }
}

/** What is wrong with the sources of truth: metas, tokens and their deprecations, against the entry's exports. */
export function validateSources({ metas, tokens, index }: Pick<ContractSources, 'metas' | 'tokens' | 'index'>) {
  const problems: string[] = [];
  const exported = entryExports(index);
  const slugs = metas.map((meta) => meta.slug);
  for (const meta of metas) {
    const where = `charts/${meta.slug}`;
    if (!SLUG.test(meta.slug)) problems.push(`${where}: the slug must be kebab-case`);
    if ((meta.status === 'deprecated') !== (meta.deprecated !== undefined))
      problems.push(`${where}: \`status: 'deprecated'\` and a \`deprecated\` field go together`);
    checkDeprecation(
      meta.deprecated,
      where,
      slugs.filter((slug) => slug !== meta.slug),
      problems,
    );
    if (meta.parts.length === 0) problems.push(`${where}: a chart documents at least one part`);
    const parts = meta.parts.map((part) => part.name);
    for (const part of meta.parts) {
      const at = `${where}/${part.name}`;
      if (!exported.has(part.name)) problems.push(`${at}: not exported from src/index.ts`);
      checkDeprecation(
        part.deprecated,
        at,
        parts.filter((name) => name !== part.name),
        problems,
      );
      const classes = new RegExp(`^nt-${meta.slug}(?:-[a-z0-9]+)*$`);
      if (part.className !== undefined && !classes.test(part.className))
        problems.push(`${at}: className "${part.className}" must be nt-${meta.slug} or nt-${meta.slug}-<part>`);
      const props = part.props.map((prop) => prop.name);
      for (const prop of part.props)
        checkDeprecation(
          prop.deprecated,
          `${at}.${prop.name}`,
          props.filter((name) => name !== prop.name),
          problems,
        );
      checkAttributes(part.dataAttributes, at, problems);
      const elements = new RegExp(`^nt-(?:${meta.slug}|chart)(?:-[a-z0-9]+)*$`);
      const seen = new Set<string>();
      for (const element of part.elements ?? []) {
        const of = `${at} .${element.className}`;
        if (!elements.test(element.className))
          problems.push(`${of}: an element class must be nt-${meta.slug}-<name> or nt-chart-<name>`);
        if (element.className === part.className) problems.push(`${of}: the part's own class is not an element`);
        if (seen.has(element.className)) problems.push(`${of}: listed twice`);
        seen.add(element.className);
        checkAttributes(element.dataAttributes, of, problems);
      }
    }
  }
  const names = tokens.map((token) => token.name);
  for (const token of tokens) {
    if (!/^--nt-chart-[a-z0-9-]+$/.test(token.name)) problems.push(`token ${token.name}: must be --nt-chart-<name>`);
    if ((token.status === 'deprecated') !== (token.deprecated !== undefined))
      problems.push(`token ${token.name}: \`status: 'deprecated'\` and a \`deprecated\` field go together`);
    checkDeprecation(
      token.deprecated,
      `token ${token.name}`,
      names.filter((name) => name !== token.name),
      problems,
    );
  }
  return problems;
}

function isManifest(value: unknown): value is Manifest {
  if (typeof value !== 'object' || value === null) return false;
  if (!('name' in value) || !('version' in value) || !('exports' in value)) return false;
  return typeof value.name === 'string' && typeof value.version === 'string' && isRecord(value.exports);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A snapshot read back from git: entries are trusted once the shape is right, as the file is generated. */
export function isContract(value: unknown): value is Contract {
  return isRecord(value) && typeof value.package === 'string' && isRecord(value.entries);
}

function isMetaModule(value: unknown): value is { meta: ChartMeta } {
  if (typeof value !== 'object' || value === null || !('meta' in value)) return false;
  const { meta } = value;
  return typeof meta === 'object' && meta !== null && 'slug' in meta && typeof meta.slug === 'string';
}

/** Reads the sources of truth from the repository: package.json, `src/index.ts` and every `*.meta.ts`. */
export async function readSources(root = ROOT): Promise<ContractSources> {
  const manifest: unknown = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  if (!isManifest(manifest)) throw new Error('package.json needs a name, a version and an exports map');
  const index = await readFile(join(root, 'src', 'index.ts'), 'utf8');
  const metas: ChartMeta[] = [];
  const charts = join(root, 'src', 'charts');
  const folders = await readdir(charts, { withFileTypes: true }).catch(() => []);
  for (const folder of folders.filter((entry) => entry.isDirectory()).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const file = join(charts, folder.name, `${folder.name}.meta.ts`);
    const module: unknown = await import(pathToFileURL(file).href).catch((error: unknown) => {
      throw new Error(`src/charts/${folder.name}: ${folder.name}.meta.ts is missing or fails to load`, {
        cause: error,
      });
    });
    const meta = isMetaModule(module) ? module.meta : undefined;
    if (!meta) throw new Error(`src/charts/${folder.name}/${folder.name}.meta.ts exports no \`meta\``);
    if (meta.slug !== folder.name)
      throw new Error(`src/charts/${folder.name}: meta.slug "${meta.slug}" must match the folder`);
    metas.push(meta);
  }
  return { manifest, metas, tokens: TOKENS, layer: LAYER, index };
}

/* -------------------------------------------------------------------------------------------------
 * Snapshot
 * -----------------------------------------------------------------------------------------------*/

function sortEntries(entries: Map<string, ContractEntry>): Record<string, ContractEntry> {
  // Code-point order, not locale order: the file must sort the same on every machine.
  return Object.fromEntries([...entries].sort(([a], [b]) => Number(a > b) - Number(a < b)));
}

/** Builds the snapshot; throws with every problem of the sources first. */
export function buildContract(sources: ContractSources): Contract {
  const problems = validateSources(sources);
  if (problems.length > 0) throw new Error(`contract: invalid sources:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  const { manifest, metas, tokens, layer, index } = sources;
  const entries = new Map<string, ContractEntry>();
  const add = (kind: ContractKind, name: string, entry: Omit<ContractEntry, 'kind'>): string => {
    const key = id(kind, name);
    entries.set(key, {
      kind,
      status: entry.status,
      ...(entry.parent ? { parent: entry.parent } : {}),
      ...(entry.detail ? { detail: entry.detail } : {}),
      ...(entry.deprecated ? { deprecated: entry.deprecated } : {}),
    });
    return key;
  };

  const chartStatus = new Map<string, ChartStatus>();
  const partIds = new Map<string, string>();
  for (const meta of metas) {
    const { status } = meta;
    chartStatus.set(meta.slug, status);
    const chart = add('chart', meta.slug, { status, deprecated: meta.deprecated });
    for (const part of meta.parts) {
      const at = `${meta.slug}/${part.name}`;
      const partId = add('part', at, { status, parent: chart, deprecated: part.deprecated });
      partIds.set(part.name, partId);
      if (part.className) add('class', `${at} .${part.className}`, { status, parent: partId });
      for (const prop of part.props) {
        add('prop', `${at}.${prop.name}`, {
          status,
          parent: partId,
          detail: {
            type: prop.type,
            ...(prop.default !== undefined ? { default: prop.default } : {}),
            required: prop.required === true,
          },
          deprecated: prop.deprecated,
        });
      }
      const addAttributes = (attributes: DataAttributeMeta[] | undefined, of: string, parent: string) => {
        for (const attribute of attributes ?? []) {
          const attributeId = add('data', `${of}[${attribute.name}]`, {
            status,
            parent,
            deprecated: attribute.deprecated,
          });
          const values = attribute.values.trim();
          if (!VALUE_LIST.test(values)) continue;
          for (const value of values.split('|').map((entry) => entry.trim())) {
            add('data-value', `${of}[${attribute.name}=${value}]`, { status, parent: attributeId });
          }
        }
      };
      addAttributes(part.dataAttributes, at, partId);
      // Elements: their class and data attributes, under the part (charts ADR-002).
      for (const element of part.elements ?? []) {
        const of = `${at} .${element.className}`;
        const classId = add('class', of, { status, parent: partId });
        addAttributes(element.dataAttributes, of, classId);
      }
    }
  }

  for (const [name, folder] of entryExports(index)) {
    const slug = /^charts\/([^/]+)$/.exec(folder)?.[1];
    const status = (slug && chartStatus.get(slug)) || 'stable';
    const parent = slug && chartStatus.has(slug) ? (partIds.get(name) ?? id('chart', slug)) : undefined;
    add('export', `${manifest.name}#${name}`, { status, parent });
  }
  for (const token of tokens) add('token', token.name, { status: token.status, deprecated: token.deprecated });
  add('layer', layer, { status: 'stable' });
  for (const subpath of Object.keys(manifest.exports)) add('subpath', subpath, { status: 'stable' });

  return {
    $comment:
      'Generated by `pnpm contract` (scripts/contract.ts): the public contract of the package (ADR-001). Do not edit by hand.',
    package: manifest.name,
    entries: sortEntries(entries),
  };
}

export function renderContract(contract: Contract): string {
  return `${JSON.stringify(contract, null, 2)}\n`;
}

/* -------------------------------------------------------------------------------------------------
 * Comparison with the base branch
 * -----------------------------------------------------------------------------------------------*/

export type Bump = 'patch' | 'minor' | 'major';

export interface Changeset {
  file: string;
  bump: Bump;
  body: string;
}

const BUMPS: Bump[] = ['patch', 'minor', 'major'];
const isBump = (value: string | undefined): value is Bump => BUMPS.some((bump) => bump === value);

/** The bump a changeset gives `packageName`, and its summary; undefined when it does not release the package. */
export function parseChangeset(file: string, text: string, packageName: string): Changeset | undefined {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  const [, header = '', body = ''] = match ?? [];
  for (const line of header.split(/\r?\n/)) {
    const [, name, bump] = /^\s*['"]?([^'"]+?)['"]?\s*:\s*['"]?(patch|minor|major)['"]?\s*$/.exec(line) ?? [];
    if (name === packageName && isBump(bump)) return { file, bump, body: body.trim() };
  }
  return undefined;
}

/** The version the pending changesets release: Changesets' own rules, where a minor in 0.x gives `0.N+1.0`. */
export function nextVersion(version: string, changesets: Changeset[]): string {
  const bump = changesets.reduce<Bump | undefined>(
    (highest, changeset) =>
      highest === undefined || BUMPS.indexOf(changeset.bump) > BUMPS.indexOf(highest) ? changeset.bump : highest,
    undefined,
  );
  const [major = 0, minor = 0, patch = 0] = (version.split(/[-+]/)[0] ?? version).split('.').map(Number);
  if (bump === 'major') return `${major + 1}.0.0`;
  if (bump === 'minor') return `${major}.${minor + 1}.0`;
  if (bump === 'patch') return `${major}.${minor}.${patch + 1}`;
  return version;
}

/** The deprecation that covers an entry: its own, or the nearest parent's. */
function effectiveDeprecation(contract: Contract, key: string): Deprecation | undefined {
  for (let current: string | undefined = key; current; current = contract.entries[current]?.parent) {
    const deprecated = contract.entries[current]?.deprecated;
    if (deprecated) return deprecated;
  }
  return undefined;
}

export interface ContractCheckInput {
  base: Contract;
  head: Contract;
  /** Changesets added by the change under test, for this package. */
  changesets: Changeset[];
  /** Current version of the package (`package.json`). */
  version: string;
}

export interface ContractCheckResult {
  errors: string[];
  /** Changes a reviewer should look at but that do not need a marker (a prop type widened, a default changed). */
  notices: string[];
  removed: string[];
  deprecated: string[];
}

const list = (ids: string[]): string => ids.map((entry) => `    - ${entry}`).join('\n');

/**
 * ui ADR-020 §7: a removal or a breaking change of a stable entry needs a `**Breaking:**` changeset (a minor in 0.x,
 * a major from 1.0) and, when the entry has a deprecation mechanism, a deprecation whose `removeIn` is reached; a new
 * deprecation needs a `**Deprecated:**` changeset; every marked changeset needs a `Migration:` list. ADR-022 §1: a
 * chart type that is new on this branch is `experimental`.
 */
export function checkContract({ base, head, changesets, version }: ContractCheckInput): ContractCheckResult {
  const errors: string[] = [];
  const notices: string[] = [];
  const removed: string[] = [];
  const breaking: string[] = [];
  const deprecated: string[] = [];
  const tooEarly: string[] = [];
  const neverDeprecated: string[] = [];
  const badWindow: string[] = [];
  const release = nextVersion(version, changesets);

  const born = Object.entries(head.entries)
    .filter(([key, entry]) => entry.kind === 'chart' && !base.entries[key] && entry.status !== 'experimental')
    .map(([key, entry]) => `${key} (${entry.status})`);
  if (born.length > 0) errors.push(`new chart types start \`experimental\` (ADR-022 §1):\n${list(born)}`);

  // A removed or demoted chart takes its parts, props and classes with it: report the topmost one only.
  const gone = new Set(Object.keys(base.entries).filter((key) => !head.entries[key]));
  const demoted = new Set(
    Object.keys(base.entries).filter(
      (key) => base.entries[key]?.status !== 'experimental' && head.entries[key]?.status === 'experimental',
    ),
  );
  for (const [key, before] of Object.entries(base.entries)) {
    const after = head.entries[key];
    const covered = before.parent !== undefined && (gone.has(before.parent) || demoted.has(before.parent));
    // Exemption rests on the base status only: going back to experimental is itself a breaking change.
    if (before.status === 'experimental') {
      if (!after && !covered)
        notices.push(`${key}: experimental entry removed — the changeset should say so in a \`**Breaking:**\` line`);
      continue;
    }
    if (!after) {
      if (covered) continue;
      removed.push(key);
      const deprecation = effectiveDeprecation(base, key);
      if (deprecation && compareVersions(release, deprecation.removeIn) < 0)
        tooEarly.push(`${key} (deprecated until ${deprecation.removeIn}; this change releases ${release})`);
      else if (!deprecation && DEPRECATABLE.has(before.kind)) neverDeprecated.push(key);
      continue;
    }
    if (after.status === 'experimental') {
      if (!covered) breaking.push(`${key}: status ${JSON.stringify(before.status)} → "experimental"`);
      continue;
    }
    if (!before.deprecated && after.deprecated) {
      deprecated.push(key);
      // The window counts from the release that ships the warning: `since` must be that release.
      const { since, removeIn } = after.deprecated;
      if (since !== release) badWindow.push(`${key}: \`since\` is ${since}, but this change releases ${release}`);
      else if (compareVersions(removeIn, earliestRemoval(since)) < 0)
        badWindow.push(`${key}: \`removeIn\` is ${removeIn}, the earliest allowed is ${earliestRemoval(since)}`);
    } else if (before.deprecated && after.deprecated) {
      const { since, removeIn } = before.deprecated;
      if (after.deprecated.since !== since || compareVersions(after.deprecated.removeIn, removeIn) < 0)
        badWindow.push(
          `${key}: a shipped deprecation keeps its \`since\` (${since}) and may only push \`removeIn\` (${removeIn}) later`,
        );
    }
    const was = before.detail ?? {};
    const now = after.detail ?? {};
    const changed = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((name) => was[name] !== now[name]);
    if (changed.length === 0) continue;
    const describe = changed.map((name) => `${name} ${JSON.stringify(was[name])} → ${JSON.stringify(now[name])}`);
    if (before.kind === 'prop' && was.required !== true && now.required === true)
      breaking.push(`${key}: ${describe.join(', ')}`);
    else notices.push(`${key}: ${describe.join(', ')} — check that no existing use breaks`);
  }

  const stable = compareVersions(version, '1.0.0') >= 0;
  const marked = (marker: string): Changeset[] => changesets.filter((changeset) => changeset.body.includes(marker));
  if (removed.length + breaking.length > 0) {
    const required = stable ? 'major' : 'minor';
    const ok = marked('**Breaking:**').some((changeset) => BUMPS.indexOf(changeset.bump) >= BUMPS.indexOf(required));
    if (!ok) {
      errors.push(
        `public contract broken without a \`${required}\` changeset marked \`**Breaking:**\` (ui ADR-020 §3):\n${list([...removed, ...breaking])}`,
      );
    }
  }
  if (tooEarly.length > 0) {
    errors.push(`deprecated entries removed before their \`removeIn\` (ui ADR-020 §4):\n${list(tooEarly)}`);
  }
  if (neverDeprecated.length > 0) {
    errors.push(
      `stable entries removed without a deprecation window: deprecate them first, with a \`deprecated\` field (ui ADR-020 §4):\n${list(neverDeprecated)}`,
    );
  }
  if (badWindow.length > 0) {
    errors.push(`deprecation window not tied to the release (ui ADR-020 §4):\n${list(badWindow)}`);
  }
  if (deprecated.length > 0) {
    const ok = marked('**Deprecated:**').some((changeset) => changeset.bump !== 'patch');
    if (!ok) {
      errors.push(
        `public contract deprecated without a \`minor\` changeset marked \`**Deprecated:**\` (ui ADR-020 §3):\n${list(deprecated)}`,
      );
    }
  }
  for (const changeset of changesets) {
    if (/\*\*(?:Breaking|Deprecated):\*\*/.test(changeset.body) && !/^Migration:/m.test(changeset.body))
      errors.push(
        `${changeset.file}: a \`**Breaking:**\` or \`**Deprecated:**\` changeset needs a \`Migration:\` list (ui ADR-020 §6)`,
      );
  }
  return { errors, notices, removed, deprecated };
}
