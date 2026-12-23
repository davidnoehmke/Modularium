import { copyFileSync, mkdirSync, realpathSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicFiles } from './public-files.mjs';
import './check-security-headers.mjs';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const output = join(root, 'public-build');

for (const file of publicFiles) {
  const segments = file.split('/');
  if (segments.some((part) => !/^[a-z0-9][a-z0-9.-]*$/.test(part))) {
    throw new Error('Invalid public path: ' + file);
  }
  const source = join(root, file);
  if (realpathSync(source) !== source || !statSync(source).isFile()) {
    throw new Error('Expected a regular, non-symlink public file: ' + file);
  }
}
rmSync(output, { recursive: true, force: true });
for (const file of publicFiles) {
  const target = join(output, file);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(root, file), target);
}
console.log('Built ' + publicFiles.length + ' allowlisted public files.');
