// Writes contract.json, the public contract snapshot (ADR-001). With --check (CI, through check-types): fails when
// the committed snapshot is stale, then compares it with the base branch's and requires the right changesets.
//
// Base: $CONTRACT_BASE (a git ref, or `none` to skip), else the pull request's base branch on GitHub Actions
// (fetched), else origin/main. Only the changesets the change adds count: a pending one on the base is not its own.
import { execFileSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  CONTRACT_FILE,
  ROOT,
  type Changeset,
  type Contract,
  buildContract,
  checkContract,
  isContract,
  parseChangeset,
  readSources,
  renderContract,
} from './contract/contract.ts';

const check = process.argv.includes('--check');
const sources = await readSources();
const contract = buildContract(sources);
const rendered = renderContract(contract);
const path = join(ROOT, CONTRACT_FILE);
const committed = await readFile(path, 'utf8').catch(() => '');

if (!check) {
  if (committed !== rendered) await writeFile(path, rendered);
  console.log(
    `contract: ${committed === rendered ? 'up to date' : 'wrote'} ${CONTRACT_FILE} (${Object.keys(contract.entries).length} entries)`,
  );
  process.exit(0);
}

if (committed !== rendered) {
  console.error(
    `contract: ${CONTRACT_FILE} is out of date — run \`pnpm --filter @getnothing/charts contract\` and commit it`,
  );
  process.exit(1);
}

const git = (...args: string[]): string =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

function baseRef(): string | undefined {
  const explicit = process.env.CONTRACT_BASE;
  if (explicit === 'none') return undefined;
  if (explicit) return explicit;
  if (process.env.GITHUB_ACTIONS === 'true') {
    const branch = process.env.GITHUB_BASE_REF;
    if (!branch) return undefined; // a push to main: the pull request was checked already
    git('fetch', '--no-tags', '--depth=1', 'origin', branch);
    return 'FETCH_HEAD';
  }
  return 'origin/main';
}

let ref: string | undefined;
try {
  ref = baseRef();
} catch (error) {
  console.error(`contract: cannot fetch the base branch: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
if (!ref) {
  console.log('contract: snapshot up to date; no base to compare with');
  process.exit(0);
}

let base: Contract;
try {
  const parsed: unknown = JSON.parse(git('show', `${ref}:${CONTRACT_FILE}`));
  if (!isContract(parsed)) throw new Error(`${CONTRACT_FILE} on ${ref} is not a contract snapshot`);
  base = parsed;
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (/does not exist|exists on disk, but not in/.test(message)) {
    console.log(`contract: snapshot up to date; ${ref} has no ${CONTRACT_FILE} yet, nothing to compare`);
    process.exit(0);
  }
  if (process.env.GITHUB_ACTIONS === 'true') {
    console.error(`contract: cannot read ${CONTRACT_FILE} on ${ref}: ${message}`);
    process.exit(1);
  }
  console.warn(`contract: snapshot up to date; cannot read ${ref} (${message.trim()}), comparison skipped`);
  process.exit(0);
}

const onBase = new Set(git('ls-tree', '--name-only', ref, '.changeset/').split('\n').filter(Boolean));
const changesets: Changeset[] = [];
for (const name of (await readdir(join(ROOT, '.changeset'))).sort()) {
  const file = `.changeset/${name}`;
  if (!name.endsWith('.md') || name === 'README.md' || onBase.has(file)) continue;
  const changeset = parseChangeset(file, await readFile(join(ROOT, file), 'utf8'), contract.package);
  if (changeset) changesets.push(changeset);
}

const result = checkContract({ base, head: contract, changesets, version: sources.manifest.version });
for (const notice of result.notices) console.log(`contract: notice: ${notice}`);
if (result.errors.length > 0) {
  console.error(`contract: ${result.errors.length} problem(s) against ${ref}:`);
  for (const error of result.errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log(
  `contract: compatible with ${ref} (${result.removed.length} removed, ${result.deprecated.length} newly deprecated, ${changesets.length} changeset(s))`,
);
