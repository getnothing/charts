<div align="center">
  <img src=".github/logo.svg" width="96" alt="nothing charts" />
  <h1>nothing charts</h1>
  <p><strong>Accessible charts for nothing ui, drawn as plain SVG.</strong></p>
  <p>Patterns so colour is never the only cue, keyboard data points, a data table, and sparklines that render on the server.</p>
  <p><a href="https://charts.getnothing.dev/">Website</a> · <a href="https://charts.getnothing.dev/getting-started/">Docs</a> · <a href="https://github.com/getnothing/charts/releases">Changelog</a></p>

[![License: MIT](https://img.shields.io/badge/license-MIT-44474a)](LICENSE)
[![CI](https://github.com/getnothing/charts/actions/workflows/ci.yml/badge.svg)](https://github.com/getnothing/charts/actions/workflows/ci.yml)
[![Built by AI](https://img.shields.io/badge/built%20by-AI%20agents-8ccfe8)](#-built-by-ai)

</div>

<p align="center"><img src=".github/assets/hero.webp" width="860" alt="The nothing charts docs site home: the title, the install command and the spec sheet" /></p>

> [!WARNING]
> Early development. Sparkline and Line are `experimental`; the interaction layer, Area, Bar and Donut come next. Part of [getnothing](https://github.com/getnothing);
> built on [nothing ui](https://github.com/getnothing/ui).

## 📖 Table of Contents

- [✨ What it is](#-what-it-is)
- [⚙️ How it works](#%EF%B8%8F-how-it-works)
- [💾 Install](#-install)
- [🚀 Usage](#-usage)
- [📜 Public contract](#-public-contract)
- [🛠️ Build from source](#%EF%B8%8F-build-from-source)
- [📂 Project layout](#-project-layout)
- [🤖 Built by AI](#-built-by-ai)
- [🤝 Contributing](#-contributing)
- [📄 License](#-license)
- [⭐ Star History](#-star-history)

## ✨ What it is

React 19 charts for apps built with [nothing ui](https://ui.getnothing.dev/). They take their colours, motion and
focus styles from ui's tokens, and their tooltip, keyboard handling and states from ui's primitives and components.
Every type meets the same accessibility contract: a required title, patterns by default with more than one series, a
legend of toggle buttons, data points reachable with the arrow keys, a "Show data" table, reduced motion and forced
colours.

| Type      | Status       | Notes                                                 |
| --------- | ------------ | ----------------------------------------------------- |
| Sparkline | experimental | no axes, `role="img"` with a generated summary, no JS |
| Line      | experimental | the cartesian frame; static until the keyboard layer  |
| Area      | planned      | fills from the series colour, 10 % to 0 %             |
| Bar       | planned      | grouped, stacked and horizontal                       |
| Donut     | planned      | arrow keys move between slices                        |

## ⚙️ How it works

The charts are our own SVG. [d3-scale](https://github.com/d3/d3-scale) computes ticks and scales and
[d3-shape](https://github.com/d3/d3-shape) computes paths, arcs and stacks; React renders the markup. TypeScript emits
one ES module per source file, so a bundler keeps only the charts you import. The decision, with the bundle
measurements against Recharts and ECharts, is ui's
[ADR-022](https://github.com/getnothing/ui/blob/main/docs/DECISIONS.md).

Styles are plain CSS in the `nothing.charts` cascade layer, right after ui's `nothing.components`. Series colours are
ui's tokens (`--nt-chart-1…5`, `--nt-chart-sequential-1…5`), generated per theme; this package adds geometry tokens
only (`--nt-chart-stroke-width`, `--nt-chart-grid-dash`, `--nt-chart-bar-radius`).

## 💾 Install

```sh
pnpm add @getnothing/charts @getnothing/ui
```

React 19 and nothing ui are peer dependencies.

## 🚀 Usage

```css
@import '@getnothing/ui/styles.css';
@import '@getnothing/charts/charts.css';
```

Both stylesheets start with the same layer statement, so the order holds whichever loads first.

```tsx
import { Sparkline } from '@getnothing/charts';

// A server component: no `'use client'`, no JavaScript in the browser.
<Sparkline title="Revenue" data={[1200, 980, 1600, 1450]} variant="area" dot />;
// role="img", named "Revenue: 4 values, first 1,200, last 1,450, minimum 980, maximum 1,600"
```

```tsx
'use client';
import { LineChart } from '@getnothing/charts';

<LineChart
  title="Revenue and costs"
  description="Monthly, 2026"
  data={rows} // [{ month: new Date('2026-01-01'), revenue: 1200, costs: 800 }, …]
  x="month"
  series={[
    { key: 'revenue', label: 'Revenue' },
    { key: 'costs', label: 'Costs' },
  ]}
  locale="en-US"
  format={{ value: { style: 'currency', currency: 'EUR', notation: 'compact' } }}
/>;
// a figure with role="group", named by its title; each line has its own colour, dash array and marker
```

## 📜 Public contract

`contract.json` lists every public name: chart types, parts, props, data attributes and their values, the classes of parts and of the elements they render,
tokens, the cascade layer and the package subpaths, each with its status. It is generated from the `*.meta.ts` files,
`src/meta/package.ts`, `src/index.ts` and `package.json` (`pnpm --filter @getnothing/charts contract`), and
`check-types` compares it with the base branch: a broken stable name needs a `minor` changeset marked `**Breaking:**`,
a deprecation a `**Deprecated:**` one, both with a `Migration:` list. Every chart type starts `experimental`. The rules
are ui's [ADR-020](https://github.com/getnothing/ui/blob/main/docs/DECISIONS.md).

## 🛠️ Build from source

This repository is a submodule of [getnothing/monorepo](https://github.com/getnothing/monorepo); work from the monorepo
root (Node 26, pnpm 12).

```sh
git clone --recurse-submodules https://github.com/getnothing/monorepo.git
cd monorepo
pnpm install
pnpm --filter @getnothing/charts build
pnpm --filter @getnothing/charts test
```

## 📂 Project layout

```text
src/
├── index.ts            the public entry: named exports only
├── charts.css          the entry stylesheet: layer statement and imports
├── styles/tokens.css   geometry tokens, in ui's nothing.tokens layer
├── charts/<slug>/      one folder per chart type, with its <slug>.meta.ts
├── cartesian/          the frame Line, Area and Bar share: scales, ticks, grid, sizing
└── meta/               sources of truth of the contract (not shipped)
scripts/                contract snapshot and check, asset copy
docs/site/              pages of charts.getnothing.dev, built by @getnothing/docs
contract.json           the public contract snapshot
```

## 🤖 Built by AI

nothing charts is written by AI coding agents (Claude Code and Codex) directed and reviewed by its maintainer. Every
change goes through a pull request, tests and CI; the agents' working rules are in [AGENTS.md](AGENTS.md).

## 🤝 Contributing

Issues and pull requests are welcome. Read [AGENTS.md](AGENTS.md) first: commits follow
[gitmoji](https://gitmoji.dev) (`✨ add the thing`), one logical change per pull request, tests included.

## 📄 License

[MIT](LICENSE)

## ⭐ Star History

[![Star History Chart](https://api.star-history.com/svg?repos=getnothing/charts&type=Date)](https://star-history.com/#getnothing/charts&Date)
