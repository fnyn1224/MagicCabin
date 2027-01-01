import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Store } from '../src/store.js';

function fixture(limit) {
  const db = new DatabaseSync(':memory:');
  return new Store(
    {
      sql: {
        exec(stmt, ...args) {
          if (stmt.includes(';')) {
            db.exec(stmt);
            return [];
          }
          return db.prepare(stmt).all(...args);
        },
      },
      transactionSync(fn) {
        db.exec('BEGIN');
        try {
          const result = fn();
          db.exec('COMMIT');
          return result;
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      },
    },
    limit,
  );
}
const make = (text = '  #!/bin/bash\n\t中文 🪄 & <>\n') => ({
  clientMessageId: crypto.randomUUID(),
  nick: '设备',
  tag: '标签',
  text,
});
test('原文按字符保留，空白、超长和无效字段拒绝', () => {
  const s = fixture(),
    m = make();
  s.write('send', m);
  assert.equal(s.list()[0].text, m.text);
  for (const text of [' \n', '中'.repeat(10923), 23])
    assert.throws(() => s.write('send', make(text)));
  assert.throws(() => s.write('send', { ...make(), tag: 'x'.repeat(21) }));
  assert.equal(s.meta().rev, 1);
});
test('同一毫秒的写按 seq 排序，限制保留数，失败重试不重复', () => {
  const s = fixture('3'),
    items = Array.from({ length: 8 }, (_, i) => make(String(i)));
  items.forEach((m) => s.write('send', m, 1));
  assert.equal(s.write('send', items[0], 2).repeated, true);
  assert.deepEqual(
    s.list().map((m) => m.text),
    ['7', '6', '5'],
  );
  assert.deepEqual(s.snapshot('8'), { rev: 8 });
});
test('旧标签和过期清空请求不覆盖新的内容', () => {
  const s = fixture(),
    m = make(),
    { id } = s.write('send', m);
  const patch = { id, previous: m.tag, tag: '新' };
  s.write('update-tag', patch);
  assert.throws(() => s.write('update-tag', patch), { status: 409 });
  assert.throws(() => s.write('clear', { rev: 1 }), { status: 409 });
  s.write('delete', { id });
  assert.throws(() => s.write('delete', { id }), { status: 404 });
  s.write('send', m);
  assert.equal(s.list().length, 0);
  s.write('send', make());
  s.write('clear', { rev: 4 });
  assert.equal(s.snapshot('4').messages.length, 0);
});
test('昵称与标签去除首尾空白，正文原样保存，失败后版本不变', () => {
  const s = fixture();
  const input = { ...make('  sample\n'), nick: '  ', tag: '  工作  ' };
  s.write('send', input);
  const [item] = s.list();
  assert.equal(item.nick, '小巫师');
  assert.equal(item.tag, '工作');
  assert.equal(item.text, input.text);
  assert.throws(() => s.write('send', { ...make(), nick: '字'.repeat(21) }));
  assert.deepEqual(s.snapshot('1'), { rev: 1 });
});
