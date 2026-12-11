# Changesets

Record a change from the monorepo root: `pnpm changeset packages/charts <patch|minor> "<summary>"` (Changesets' own
CLI resolves the monorepo as its root). During 0.x: a new public chart type is a `minor`; fixes, docs and internal
changes are a `patch`. A change that breaks or deprecates a stable contract is a `minor` marked `**Breaking:**` or
`**Deprecated:**`, followed by a `Migration:` list (ADR-001, after ui's ADR-020); `pnpm check-types` enforces it.
