## What

<!-- One concern per pull request. Link the issue or board task. -->

## Checklist

- [ ] `pnpm --filter @getnothing/charts build test lint check-types` passes
- [ ] Changeset added (`minor` for a new public chart type, `patch` otherwise) — or not user-facing
- [ ] `contract.json` regenerated (`pnpm --filter @getnothing/charts contract`) when the public API changed
- [ ] Keyboard, screen reader, patterns, forced colours and reduced motion checked (charts)
- [ ] Docs updated (`docs/site`, README) where relevant

## Bundle impact

<!-- Size of the new or changed entry points, if any. -->
