import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseState, reconcile, acknowledge, visibleEnough } from '../public/unread.js';

const msg = (id, timestamp = 10) => ({
  id,
  timestamp,
  nick: 'sender',
  text: 'private body',
  tag: 'topic',
});
const snap = (rev, ...messages) => ({ rev, messages });
const own = new Set(['mine']);

test('首次载入建立同步位置，已读、未读和 NEW 互斥，持久化不含正文', () => {
  const baseline = reconcile(null, snap(1, msg('a')), own);
  assert.deepEqual(baseline, { rev: 1, head: { id: 'a', timestamp: 10 }, fresh: [], dots: [] });
  const state = reconcile(baseline, snap(4, msg('c'), msg('mine'), msg('b'), msg('a')), own);
  assert.deepEqual(state.fresh, ['c', 'b']);
  assert.doesNotMatch(JSON.stringify(state), /private body|sender|topic/);
  const seen = acknowledge(state, new Set(['c']), true);
  assert.deepEqual(seen.fresh, ['b']);
  assert.deepEqual(seen.dots, ['c']);
  const read = acknowledge(seen, new Set(['c']));
  assert.deepEqual(acknowledge(read, new Set(['c']), true), read);
  assert.deepEqual(parseState(JSON.stringify(read)), read);
});
test('改标签不会生成新提醒，删除、淘汰及清空不留下未读', () => {
  let state = reconcile(null, snap(0), own);
  state = reconcile(state, snap(2, msg('b'), msg('a')), own);
  state = acknowledge(state, new Set(['a']), true);
  state = acknowledge(state, new Set(['b']));
  state = reconcile(state, snap(3, { ...msg('b'), tag: 'changed' }, msg('a')), own);
  assert.deepEqual(state.fresh, []);
  assert.deepEqual(state.dots, ['a']);
  state = reconcile(state, snap(4, msg('c'), msg('b')), own);
  assert.deepEqual(state.dots, []);
  assert.deepEqual(state.fresh, ['c']);
  assert.deepEqual(reconcile(state, snap(5), own), { rev: 5, head: null, fresh: [], dots: [] });
});
test('离线期间原首条被删除，旧标签页不可回滚较新进度', () => {
  const first = reconcile(null, snap(2, msg('b', 4), msg('a', 1)), own);
  const state = reconcile(first, snap(4, msg('c', 6), msg('a', 1)), own);
  assert.deepEqual(state.fresh, ['c']);
  assert.deepEqual(reconcile(state, snap(2, msg('a')), own), state);
  const sameTime = reconcile(first, snap(4, msg('d', 4), msg('a', 1)), own, {
    rev: 2,
    ids: new Set(['a', 'b']),
  });
  assert.deepEqual(sameTime.fresh, ['d']);
  const read = acknowledge(state, new Set(['c']));
  assert.deepEqual(reconcile(read, snap(4, msg('c', 6), msg('a', 1)), own), read);
});
test('损坏的设备状态不恢复，超过一半可见才计时，超长卡片按视口计算', () => {
  for (const bad of ['', '{', 'null', '{}', '{"rev":1,"head":null,"fresh":["x"],"dots":["x"]}'])
    assert.equal(parseState(bad), null);
  const box = (top, height) => ({ top, bottom: top + height, height });
  const viewport = box(100, 400);
  assert.equal(visibleEnough(box(450, 100), viewport), true);
  assert.equal(visibleEnough(box(451, 100), viewport), false);
  assert.equal(visibleEnough(box(0, 180), viewport), false);
  assert.equal(visibleEnough(box(-1500, 1800), viewport), true);
  assert.equal(visibleEnough(box(0, 900), box(100, 0)), false);
});
test('原首条离线删除后，同毫秒的历史消息不重报，新消息不漏报', () => {
  const first = reconcile(null, snap(2, msg('b'), msg('a')), own);
  const saved = parseState(JSON.stringify(first));
  const next = reconcile(saved, snap(4, msg('c'), msg('a')), own);
  assert.deepEqual(next.fresh, ['c']);
});
