// The stylesheet contract of ADR-022 §1 and §4: ui's layer order with nothing.charts appended, geometry tokens only
// (never a name ui declares), every chart rule in nothing.charts, and no literal duration in motion.
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { LAYER, TOKENS } from '../meta/package.ts';

const SRC = join(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const read = (path: string): string => readFileSync(path, 'utf8');
const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The first `@layer a, b, c;` statement of a stylesheet, as a list. */
function layerStatement(css: string): string[] {
  const match = /@layer\s+([^{;]+);/.exec(strip(css));
  if (!match) throw new Error('no @layer statement');
  return (match[1] as string).split(',').map((name) => name.trim());
}

/** Every stylesheet under src/, relative to it. */
const stylesheets = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.css'))
  .sort();

/** Top-level blocks of a stylesheet: `@layer x { … }` and plain rules, with their prelude. */
function topLevelBlocks(css: string): string[] {
  const blocks: string[] = [];
  let depth = 0;
  let start = 0;
  const code = strip(css);
  for (let i = 0; i < code.length; i++) {
    const char = code[i];
    if (char === ';' && depth === 0) start = i + 1;
    else if (char === '{') {
      if (depth === 0) blocks.push(code.slice(start, i).trim());
      depth++;
    } else if (char === '}') {
      depth--;
      if (depth === 0) start = i + 1;
    }
  }
  return blocks;
}

describe('charts.css', () => {
  const charts = read(join(SRC, 'charts.css'));

  it("repeats ui's layer statement with nothing.charts appended", () => {
    const ui = layerStatement(read(require.resolve('@getnothing/ui/styles.css')));
    expect(layerStatement(charts)).toEqual([...ui, LAYER]);
  });

  it('imports every other stylesheet of the package', () => {
    const imported = [...strip(charts).matchAll(/@import\s+['"]\.\/([^'"]+)['"]/g)].map((match) => match[1]);
    expect(imported.sort()).toEqual(stylesheets.filter((file) => file !== 'charts.css'));
  });
});

describe('geometry tokens', () => {
  const css = strip(read(join(SRC, 'styles', 'tokens.css')));

  it('declares exactly the tokens of src/meta/package.ts, with their values, in nothing.tokens', () => {
    expect(topLevelBlocks(css)).toEqual(['@layer nothing.tokens']);
    const declared = [...css.matchAll(/(--nt-[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1], match[2]?.trim()]);
    expect(declared).toEqual(TOKENS.map((token) => [token.name, token.value]));
  });

  it('never declares a name ui declares (ui owns the chart colours)', () => {
    const ui = JSON.parse(read(require.resolve('@getnothing/ui/tokens.json'))) as { tokens: Array<{ cssVar: string }> };
    const names = new Set(ui.tokens.map((token) => token.cssVar));
    expect(TOKENS.filter((token) => names.has(token.name))).toEqual([]);
  });
});

describe('every stylesheet', () => {
  it('puts its rules in @layer nothing.charts (the entry and the tokens apart)', () => {
    const misplaced = stylesheets
      .filter((file) => file !== 'charts.css' && file !== join('styles', 'tokens.css'))
      .filter((file) => !topLevelBlocks(read(join(SRC, file))).every((block) => block === `@layer ${LAYER}`));
    expect(misplaced).toEqual([]);
  });

  it('takes motion durations from ui tokens, never literals (reduced motion, ADR-022 §4)', () => {
    const literal = /(?:transition|animation)(?:-duration|-delay)?\s*:[^;]*\b\d*\.?\d+m?s\b/;
    expect(stylesheets.filter((file) => literal.test(strip(read(join(SRC, file)))))).toEqual([]);
  });
});
