import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const outfile = path.join(here, '.build', 'export.mjs');

await build({
  entryPoints: [path.join(here, 'export-entry.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  outfile,
  external: ['@napi-rs/canvas'],
  nodePaths: [path.join(here, 'node_modules')],
  logLevel: 'info',
});

await import(pathToFileURL(outfile).href);
