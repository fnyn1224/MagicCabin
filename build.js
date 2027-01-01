import { readFileSync, writeFileSync } from 'node:fs';
const assets = {};
for (const [path, type] of Object.entries({
  '/': 'text/html',
  '/styles.css': 'text/css',
  '/code.js': 'text/javascript',
  '/app.js': 'text/javascript',
})) {
  const file = path === '/' ? '/index.html' : path;
  assets[path] = [type + '; charset=utf-8', readFileSync('public' + file, 'utf8')];
}
writeFileSync('src/assets.generated.js', 'export default ' + JSON.stringify(assets) + ';\n');
