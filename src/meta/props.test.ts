// Props drift (charts ADR-001): the props a meta documents are exactly the props the part's `<Part>Props` interface
// declares in `src/charts/<slug>/<slug>.tsx`. Native element props come from React's types and are not documented.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readSources } from '../../scripts/contract/contract.ts';

const CHARTS = join(import.meta.dirname, '..', 'charts');

/** Names of the members of `interface <name> … { … }` in a source file, or undefined when it does not declare it. */
function declaredProps(source: string, name: string): string[] | undefined {
  const start = new RegExp(`\\binterface\\s+${name}\\b`).exec(source);
  if (!start) return undefined;
  const open = source.indexOf('{', start.index);
  const members: string[] = [];
  let depth = 0;
  // Each line of the body, with the depth it starts at: a member is a line that starts at depth 1.
  let line = '';
  let lineDepth = 0;
  for (let i = open; i < source.length; i++) {
    const char = source[i] as string;
    if (char === '\n') {
      const member = /^\s*(?:readonly\s+)?([A-Za-z_$][\w$]*)\??\s*:/.exec(line);
      if (lineDepth === 1 && member) members.push(member[1] as string);
      line = '';
      lineDepth = depth;
      continue;
    }
    line += char;
    if (char === '{') depth++;
    else if (char === '}' && --depth === 0) break;
  }
  return members;
}

describe('declaredProps', () => {
  it('reads the top-level members of an interface, not nested ones', () => {
    const source = `export interface FooProps extends Omit<\n  ComponentProps<'svg'>,\n  'children'\n> {\n  /** Doc: with a colon. */\n  data: readonly number[];\n  options?: {\n    nested: boolean;\n  };\n  readonly label?: string | undefined;\n}\n`;
    expect(declaredProps(source, 'FooProps')).toEqual(['data', 'options', 'label']);
    expect(declaredProps(source, 'BarProps')).toBeUndefined();
  });
});

describe('every chart meta', async () => {
  const { metas } = await readSources();

  it.each(metas.flatMap((meta) => meta.parts.map((part) => [meta.slug, part] as const)))(
    '%s: documents exactly the props of its part %#',
    (slug, part) => {
      const source = readFileSync(join(CHARTS, slug, `${slug}.tsx`), 'utf8');
      const declared = declaredProps(source, `${part.name}Props`);
      expect(declared, `${part.name}Props is not declared in ${slug}.tsx`).toBeDefined();
      expect(part.props.map((prop) => prop.name).sort()).toEqual([...(declared ?? [])].sort());
    },
  );
});
