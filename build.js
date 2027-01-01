import { readFileSync, writeFileSync } from 'node:fs';
const assets = {};
for (const [path, type] of Object.entries({
  '/': 'text/html',
  '/dust.svg': 'image/svg+xml',
  '/logo.svg': 'image/svg+xml',
  '/favicon.svg': 'image/svg+xml',
  '/styles.css': 'text/css',
  '/code.js': 'text/javascript',
  '/app.js': 'text/javascript',
})) {
  const file = path === '/' ? '/index.html' : path;
  assets[path] = [type + '; charset=utf-8', readFileSync('public' + file, 'utf8')];
}
// Preserve the fallback icon's binary bytes when embedding it in the Worker module.
const icon = readFileSync('public/favicon.ico');
writeFileSync(
  'src/assets.generated.js',
  'const assets = ' +
    JSON.stringify(assets) +
    ';\n' +
    'assets["/favicon.ico"] = ["image/x-icon", new Uint8Array([' +
    icon.join(',') +
    '])];\n' +
    'export default assets;\n',
);
