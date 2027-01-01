import { test } from 'node:test';
import assert from 'node:assert/strict';
import { language, tokenize } from '../public/code.js';

test('常见代码、配置及围栏只做显示识别', () => {
  for (const [src, lang] of [
    ['const send = async () => true;', 'JavaScript'],
    ['function ping() {return true}', 'JavaScript'],
    ['console.log("ok")', 'JavaScript'],
    ['interface Msg { text: string }', 'TypeScript'],
    ['{"a":[1,false]}', 'JSON'],
    ['name: demo\njobs:\n  test:\n    runs-on: ubuntu-latest', 'YAML'],
    ['---\nsteps:\n  - run: test', 'YAML'],
    ['\x60\x60\x60yml\nx: 1\n\x60\x60\x60', 'YAML'],
    ['~~~js\nalert(42)\n~~~', 'JavaScript'],
    ['\x60\x60\x60rust\nfn main() {}\n\x60\x60\x60', 'RUST'],
    ['#!/bin/bash\necho x', 'Shell'],
    ['def hello(x):\n    print(x)', 'Python'],
    ['SELECT * FROM records', 'SQL'],
    ['<script>test()</script>', 'HTML'],
    ['.hello { color: red; }', 'CSS'],
    ['[env]\nname="hello"', '配置'],
  ])
    assert.equal(language(src), lang, src);
});
test('普通消息、单个链接、话题及不完整围栏保留普通文本', () => {
  for (const s of [
    '#留言 今天好',
    '  https://example.com/?v=123\n',
    '今晚八点\n地点稍后通知',
    '12:30',
    'ok: thanks',
    '[说明]',
    '\x60\x60\x60js\n普通文字',
    '1 + 2 = 3',
  ])
    assert.equal(language(s), '', s);
});
test('着色范围互不重叠，保留原始字符并限制复杂输入的节点数量', () => {
  const s = '  const hello = "你好 <script>"; // hello\n\treturn true;\n';
  const spans = tokenize(s, 'JavaScript');
  assert.deepEqual(
    spans.map(({ start, end }) => s.slice(start, end)),
    ['const', '"你好 <script>"', '// hello', 'return', 'true'],
  );
  assert(spans.every((v, i) => !i || v.start >= spans[i - 1].end));
  assert(tokenize('1,'.repeat(16000), 'JSON').length <= 1600);
  assert.equal(tokenize('site: https://example.com # link', 'YAML').at(-1).kind, 'comment');
});

test('未闭合字符串中的转义引号只扫描一次', () => {
  const input = '"' + '\\"'.repeat(15000) + '\nconst n = 1';
  const tokens = tokenize(input, 'JavaScript');
  assert.deepEqual(tokens[0], { start: 0, end: 30001, kind: 'string' });
  assert.equal(tokens[1].kind, 'keyword');
});
