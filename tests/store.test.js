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
  for (const text of [' \n', '中'.repeat(10923), 23]) assert.throws(() => s.write('send', make(text)));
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
test('KV 旧记录逐字段迁移，失败回滚，清空后也不能误导入', () => {
  const s = fixture(),
    m = { id: 'm-1', nick: '手机', text: '  test\n', timestamp: 3, tag: 'A' };
  assert.throws(() => s.importLegacy([m, m]));
  assert.equal(s.list().length, 0);
  assert.throws(() => s.importLegacy([m, { ...m, id: 'm-2', text: '' }]));
  assert.equal(s.meta().rev, 0);
  assert.equal(s.importLegacy([m]).count, 1);
  assert.deepEqual({ ...s.list()[0] }, m);
  s.write('clear', { rev: 1 });
  assert.throws(() => s.importLegacy([m]), { status: 409 });
});
