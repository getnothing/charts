# AGENTS.md

Guide for every agent and human working on nothing charts. Read this, then [docs/DECISIONS.md](docs/DECISIONS.md) and
ui's [ADR-022](https://github.com/getnothing/ui/blob/main/docs/DECISIONS.md), which sets the package, the engine, the
colours, the accessibility contract and the look.

## Ground rules

- **Everything in the repository is in English**: code, comments, docs, commits, PRs, task descriptions.
- **Reuse ui, never copy it**: `Popper`, `RovingFocus`, `VisuallyHidden` and `Presence` from
  `@getnothing/ui/primitives`; `EmptyState`, `Skeleton` and the tokens from `@getnothing/ui`. Charts never ship a
  second copy of any of these (ADR-022 §1).
- **Runtime dependencies**: `d3-scale` and `d3-shape` only. A new one needs an ADR in `docs/DECISIONS.md`.
- **No engine type in the public API**: props are ours; d3 types never appear in an exported signature or a meta.
- **Colours belong to ui** (`--nt-chart-1…5`, `--nt-chart-sequential-1…5`). This package declares geometry tokens only
  (`src/meta/package.ts`); a test fails if a name is declared by both.
- Accessibility is never traded for speed: every type meets the contract of ADR-022 §4 before it leaves `experimental`.

## Commands

This repository is the `packages/charts` submodule of [getnothing/monorepo](https://github.com/getnothing/monorepo):
work from the monorepo root (Node 26, pnpm 12).

```sh
pnpm install
pnpm --filter @getnothing/charts build         # tsc emit (one module per file) + CSS copy
pnpm --filter @getnothing/charts test          # vitest, jsdom, Testing Library
pnpm --filter @getnothing/charts lint
pnpm --filter @getnothing/charts check-types   # contract check against the base branch, then tsc
pnpm --filter @getnothing/charts contract      # rewrite contract.json after a public change
pnpm changeset packages/charts minor "Add Sparkline"
```

## Where things go

```text
src/
├── index.ts                  public entry: one named export per public name, never `export *`
├── charts.css                ui's layer statement + nothing.charts, then one @import per stylesheet
├── styles/tokens.css         geometry tokens, in @layer nothing.tokens
├── meta/                     contract sources of truth (types, layer, tokens); not shipped
└── charts/<slug>/            one chart type:
    ├── <slug>.tsx            React implementation
    ├── <slug>.css            styles in @layer nothing.charts
    ├── <slug>.meta.ts        `export const meta: ChartMeta` (status 'experimental' at first)
    ├── <slug>.test.tsx       unit, keyboard, SSR and reduced-motion tests
    └── index.ts              public exports
```

## Conventions

- Follow ui's conventions (its AGENTS.md): React 19 `ref` as a prop, `'use client'` only where state or effects are
  used, explicit `.ts`/`.tsx` import extensions, `nt-<slug>` and `nt-<slug>-<part>` classes, state through `data-*`.
- Motion durations come from ui's motion tokens; a literal duration in a `transition` or `animation` fails a test.
- Every rule of a chart stylesheet sits in `@layer nothing.charts`; `charts.css` imports every stylesheet (tested).
- Tests: Testing Library queries by role and name; keyboard paths with `user-event`.

## Contract and releases

- `contract.json` is the public contract snapshot (ADR-001). Regenerate it with `pnpm --filter @getnothing/charts
  contract` whenever a meta, a token, `src/index.ts` or the `exports` map changes; CI fails when it is stale.
- A new chart type starts `experimental`. Breaking or deprecating a stable name needs a `minor` changeset marked
  `**Breaking:**` or `**Deprecated:**` with a `Migration:` list (ui ADR-020); `check-types` enforces it.
- `@getnothing/ui` is a peer `>=X.Y.Z <1` (ADR-021): raise the floor to the ui release that added what a change starts
  using (the chart colour tokens, EmptyState, Skeleton…), in the same pull request.
- A pull request that changes the package carries a changeset (`minor` for a new chart type). On merge the Release
  workflow applies it, tags `v<version>` and creates the GitHub Release; version `0.0.0` is never released.

## Workflow

- One branch and one PR per task. **Gitmoji commits** (the `gitmoji` skill in `.agents/skills`): `<emoji> <subject>`,
  lowercase imperative English, at most 50 characters. No `Co-Authored-By` trailer or AI attribution. Pull request
  titles follow the same rule.
- The AVA board (project N*thing) is the live task state: keep your task's status and checklist true.
