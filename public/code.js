// Presentation only. Never interpolate a message into HTML or execute a snippet.
const names = new Map([
  ['js', 'JavaScript'],
  ['jsx', 'JSX'],
  ['javascript', 'JavaScript'],
  ['ts', 'TypeScript'],
  ['tsx', 'TSX'],
  ['typescript', 'TypeScript'],
  ['py', 'Python'],
  ['python', 'Python'],
  ['sh', 'Shell'],
  ['shell', 'Shell'],
  ['bash', 'Shell'],
  ['zsh', 'Shell'],
  ['yml', 'YAML'],
  ['yaml', 'YAML'],
  ...'json html xml css sql go rust java php toml c cpp csharp'
    .split(' ')
    .map((k) => [k, k.toUpperCase()]),
]);
export function language(text) {
  const src = text.trim();
  const fence = /^(\x60{3}|~~~)[ \t]*([\w.+#-]{0,24})[ \t]*\r?\n/.exec(src);
  if (fence && src.endsWith('\n' + fence[1]))
    return names.get(fence[2].toLowerCase()) || fence[2] || '代码';
  if (/^[\[{]/.test(src)) {
    try {
      JSON.parse(src);
      return 'JSON';
    } catch {}
  }
  const start = src.slice(0, 4096);
  if (
    /^#![^\n]*\bpython[\d.]*\b/.test(start) ||
    /^[ \t]*(?:def\s+\w+\s*\(|from\s+[\w.]+\s+import\s|(?:import\s+[\w.]+|class\s+\w+:)[ \t]*$|print\s*\()/m.test(
      start,
    )
  )
    return 'Python';
  if (
    /^#![^\n]*\b(?:ba|z|da|k)?sh\b|^(?:sudo |npm (?:run|install|ci)\b|git (?:clone|status|pull|push|checkout)\b|docker (?:run|compose|build)\b|curl -|export \w+=)/.test(
      start,
    )
  )
    return 'Shell';
  if (/^(?:<!doctype html|<\?xml|<\/?[a-z][\w:-]*(?:\s[^>]*>|\/?>))/i.test(start))
    return /^<\?xml/.test(start) ? 'XML' : 'HTML';
  if (
    /^[ \t]*(?:export\s+)?(?:interface\s+\w+[\s<{]|type\s+\w+\s*=|(?:const|let|var)\s+\w+\s*:\s*[\w[{])/m.test(
      start,
    )
  )
    return 'TypeScript';
  if (
    /^[ \t]*(?:(?:export\s+(?:default\s+)?)?(?:(?:const|let|var)\s+(?:[\w$]+|[\[{][^\n=]*[\]}])\s*=|(?:async\s+)?function\s*[\w$]*\s*\(|class\s+\w+\s*\{)|import\s+.*\s+from\s+['"]|console\.\w+\(|(?:document|window)\.\w+\(|(?:\([^)\n]*\)|\w+)\s*=>|export default \{)/m.test(
      start,
    )
  )
    return 'JavaScript';
  if (
    /^(?:select\b[^;]+?\bfrom\b|insert\s+into\b|create\s+table\b|delete\s+from\b|update\s+\S+\s+set\b)/i.test(
      start,
    )
  )
    return 'SQL';
  if (/^[.#]?[\w-][^{}\n]*\{\s*[\w-]+\s*:/.test(start)) return 'CSS';
  if (
    /^[ \t]*(?:-\s+)?[\w.-]+:(?:[ \t]|$)/m.test(start) &&
    (start.match(/^[ \t]*(?:- +)?[\w.-]+:(?:[ \t]|$)/gm)?.length >= 2 ||
      /^[\w.-]+:\s*\n\s+- /.test(start))
  )
    return 'YAML';
  if (/^\[[\w.-]+\]\r?\n[\w.-]+\s*=/.test(start) || start.match(/^[\w.-]+=/gm)?.length >= 2)
    return '配置';
  return '';
}

const keywords = new Set(
  'as async await break case catch class const continue def default delete do else export extends finally for from function if import in instanceof interface let new of pass raise return switch throw try type var while with yield echo fi then done select where join insert into update order by limit group table create set values and or not'.split(
    ' ',
  ),
);
const literal = /^(?:true|false|null|undefined|none|\d[\w.]*)$/i;
// Consume unfinished strings to the end of the line instead of rescanning each
// escaped quote. Limit colored spans for large snippets, leaving the rest legible.
export function tokenize(text, lang) {
  const hash = ['Python', 'Shell', 'YAML', 'TOML', '配置'].includes(lang);
  const comment = hash ? '#.*' : lang === 'SQL' ? '--.*' : '//.*';
  const pattern = new RegExp(
    '(' +
      comment +
      ')|' +
      String.raw`(?:"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|\x60(?:\\.|[^\x60\\\n])*\x60?)|[\w$]+(?:\.\d+)?|[{}[\](),;:=<>]+`,
    'g',
  );
  const tokens = [];
  for (const m of text.matchAll(pattern)) {
    const word = m[0],
      end = m.index + word.length;
    let kind;
    if (m[1]) kind = 'comment';
    else if (/^[ \t]*:/.test(text.slice(end, end + 12)) && /^[\w$"']/.test(word)) kind = 'key';
    else if (/^['"\x60]/.test(word)) kind = 'string';
    else if (literal.test(word)) kind = 'value';
    else if (keywords.has(lang === 'SQL' ? word.toLowerCase() : word)) kind = 'keyword';
    else if (/^[\w$]/.test(word) && /^[ \t]*\(/.test(text.slice(end, end + 12))) kind = 'fn';
    if (kind) tokens.push({ start: m.index, end, kind });
    if (tokens.length >= 1600) break;
  }
  return tokens;
}
