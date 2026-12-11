// Copies every CSS file from src/ to dist/, preserving paths: tsc emits the modules (ADR-007), not the styles.
import { cp, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const src = join(root, 'src');
const dist = join(root, 'dist');

const entries = await readdir(src, { recursive: true, withFileTypes: true });
const assets = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.css'));
await Promise.all(
  assets.map((entry) => {
    const from = join(entry.parentPath, entry.name);
    return cp(from, join(dist, relative(src, from)));
  }),
);
console.log(`copied ${assets.length} stylesheet(s) to dist/`);
