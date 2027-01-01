import { readFileSync, writeFileSync } from 'node:fs';
const assets = {};
for (const [path, type] of Object.entries({
  '/': 'text/html',
  '/dust.svg': 'image/svg+xml',
  '/logo.svg': 'image/svg+xml',
  '/favicon.svg': 'image/svg+xml',
  '/styles.css': 'text/css',
  '/unread.js': 'text/javascript',
  '/code.js': 'text/javascript',
  '/app.js': 'text/javascript',
})) {
  const file = path === '/' ? '/index.html' : path;
  assets[path] = [type + '; charset=utf-8', readFileSync('public' + file, 'utf8')];
}
// Use the existing favicon artwork, replacing its top-right star with a high-contrast dot.
const [svgType, favicon] = assets['/favicon.svg'];
assets['/favicon-unread.svg'] = [
  svgType,
  favicon.replace(
    /<path fill="#FFB430"[^>]*\/>/,
    '<circle cx="51" cy="13" r="11" fill="#f43f5e" stroke="white" stroke-width="3"/>',
  ),
];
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
