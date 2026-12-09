// Copies the native web build (dist-native/) into electron/web and syncs the desktop app version
// with the root package.json. Run after `npm run build:native`.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const root = JSON.parse(readFileSync('package.json', 'utf8'));
if (!existsSync('dist-native/index.html')) {
  console.error('dist-native/ missing: run `npm run build:native` first');
  process.exit(1);
}
rmSync('electron/web', { recursive: true, force: true });
cpSync('dist-native', 'electron/web', { recursive: true });
const pkgPath = 'electron/package.json';
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
if (pkg.version !== root.version) {
  pkg.version = root.version;
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
}
console.log(`electron/web ready (version ${root.version})`);
