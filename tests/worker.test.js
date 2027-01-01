import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare, convertV4MiniflareOptions as options } from 'miniflare';
import { once } from 'node:events';

const origin = 'https://unit.invalid';
const password = crypto.randomUUID();
const config = {
  modules: true,
  scriptPath: 'dist/index.js',
  compatibilityDate: '2026-05-01',
  durableObjects: { ROOM: { className: 'Cabin', useSQLite: true } },
  bindings: { STAGE: 'test', CHAT_PASSWORD: password, MAX_MESSAGES: '100' },
};
function call(mf, path, body, cookie = '', from = origin) {
  return mf.dispatchFetch(origin + '/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { origin: from, cookie, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
}
async function login(mf) {
  const res = await call(mf, 'login', { password });
  assert.equal(res.status, 200);
  const header = res.headers.get('Set-Cookie');
  assert.match(header, /HttpOnly; Secure; Path=\/; SameSite=Strict; Max-Age=1800/);
  assert(!header.includes(password));
  return header.split(';')[0];
}
test('隔离 workerd：未配置暗号拒绝访问，错误登录限流', async (t) => {
  const mf = new Miniflare(options({ ...config, bindings: { STAGE: 'test' } }));
  t.after(() => mf.dispose());
  assert.equal((await call(mf, 'session')).status, 503);
  await mf.setOptions(options(config));
  for (let i = 0; i < 9; i++)
    assert.equal((await call(mf, 'login', { password: 'invalid' })).status, i === 8 ? 429 : 401);
});
test('隔离 workerd：WebSocket、跨端并发、失效会话及改密', async (t) => {
  const mf = new Miniflare(options(config));
  t.after(() => mf.dispose());
  assert.equal((await call(mf, 'messages')).status, 401);
  const a = await login(mf),
    b = await login(mf);
  assert.notEqual(a, b);
  assert.equal((await call(mf, 'clear', { rev: 0 }, a, 'https://other.invalid')).status, 403);
  const ws = async (from) =>
    mf.dispatchFetch(origin + '/api/stream', {
      headers: { cookie: b, origin: from, upgrade: 'websocket' },
    });
  assert.equal((await ws('https://other.invalid')).status, 403);
  const stream = (await ws(origin)).webSocket;
  const next = () =>
    once(stream, 'message', { signal: AbortSignal.timeout(4000) }).then(([m]) => m.data);
  const first = next();
  stream.accept();
  assert.equal(JSON.parse(await first).rev, 0);
  const pong = next();
  stream.send('ping');
  assert.equal(await pong, 'pong');
  const changed = next();
  const send = () => ({ text: 'hello', clientMessageId: crypto.randomUUID() });
  const firstJob = send();
  const results = await Promise.all(
    [firstJob, firstJob, ...Array.from({ length: 19 }, send)].map((m, i) =>
      call(mf, 'send', m, i % 2 ? a : b),
    ),
  );
  assert(results.every((r) => r.status === 200));
  assert.deepEqual(JSON.parse(await changed), { rev: 1 });
  const snapshot = await (await call(mf, 'messages', null, b)).json();
  assert.equal(snapshot.rev, 20);
  assert.equal(snapshot.messages.length, 20);
  assert.equal((await call(mf, 'logout', {}, b)).status, 200);
  assert.equal((await call(mf, 'messages', null, b)).status, 401);
  assert.equal((await call(mf, 'messages', null, a)).status, 200);
  const changedPassword = crypto.randomUUID();
  await mf.setOptions(
    options({ ...config, bindings: { ...config.bindings, CHAT_PASSWORD: changedPassword } }),
  );
  assert.equal((await call(mf, 'messages', null, a)).status, 401);
  const loginAfterRotation = await call(mf, 'login', { password });
  assert.equal(loginAfterRotation.status, 401);
  const fresh = await call(mf, 'login', { password: changedPassword });
  assert.equal(fresh.status, 200);
  const cookie = fresh.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await (await call(mf, 'messages', null, cookie)).json()).messages.length, 20);
});
test('隔离 workerd：旧 KV 只读导入、写入保护与重入拒绝', async (t) => {
  const secret = crypto.randomUUID();
  const mf = new Miniflare(
    options({
      ...config,
      kvNamespaces: ['LEGACY'],
      bindings: { ...config.bindings, MIGRATION_SECRET: secret },
    }),
  );
  t.after(() => mf.dispose());
  const old = [{ id: 'old-1', tag: 'A', nick: '电脑', text: '   ok\n', timestamp: 123 }];
  const kv = await mf.getKVNamespace('LEGACY');
  await kv.put('msgs', JSON.stringify(old));
  const c = await login(mf);
  assert.equal((await call(mf, 'clear', { rev: 0 }, c)).status, 409);
  assert.equal((await call(mf, 'migrate', {}, c)).status, 403);
  assert.equal((await call(mf, 'migrate', { secret }, c)).status, 200);
  assert.equal((await call(mf, 'migrate', { secret }, c)).status, 409);
  assert.deepEqual((await (await call(mf, 'messages', null, c)).json()).messages, old);
  assert.deepEqual(await kv.get('msgs', 'json'), old);
});

test('首次加载不挂载密码框，图标可用且临时预览已移除', async (t) => {
  const mf = new Miniflare(options(config));
  t.after(() => mf.dispose());
  const home = await mf.dispatchFetch(origin + '/');
  const html = await home.text();
  assert.match(html, /<template id="loginForm">[\s\S]*?type="password"[\s\S]*?<\/template>/);
  assert.doesNotMatch(html.replace(/<template[^>]*>[\s\S]*?<\/template>/g, ''), /type="password"/);
  assert.doesNotMatch(html, /id="sound"/);
  const unreadIcon = await mf.dispatchFetch(origin + '/favicon-unread.svg');
  assert.equal(unreadIcon.status, 200);
  assert.match(unreadIcon.headers.get('Content-Type'), /^image\/svg\+xml/);
  assert.match(await unreadIcon.text(), /<circle [^>]*#f43f5e/);
  for (const file of ['/app.js', '/unread.js']) {
    const asset = await mf.dispatchFetch(origin + file);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('Content-Type'), /^text\/javascript/);
    const script = await asset.text();
    assert.equal(script, await readFile('public' + file, 'utf8'));
    assert.doesNotMatch(script, /AudioContext/);
  }
  for (const path of ['/logo.svg', '/favicon.svg', '/favicon.ico']) {
    assert.ok(html.includes('"' + path + '"'));
    const asset = await mf.dispatchFetch(origin + path);
    assert.equal(asset.status, 200);
    assert.match(
      asset.headers.get('Content-Type'),
      path.endsWith('svg') ? /^image\/svg\+xml/ : /^image\/x-icon/,
    );
    assert.deepEqual(Buffer.from(await asset.arrayBuffer()), await readFile('public' + path));
  }
  for (const path of [
    '/icons',
    '/icons/',
    '/icons/new.css',
    '/icons/preview.css',
    '/icons/preview.js',
    '/preview',
    '/preview/',
    '/preview/view.js',
    '/preview/C.svg',
    '/design',
    '/design/',
    '/design/view.js',
    '/design/view.css',
  ]) {
    assert.equal((await mf.dispatchFetch(origin + path)).status, 404);
  }
});

test('微尘封印背景随 Worker 提供，不依赖消息内容', async (t) => {
  const mf = new Miniflare(options(config));
  t.after(() => mf.dispose());
  const css = await (await mf.dispatchFetch(origin + '/styles.css')).text();
  assert.match(css, /url\(['"]?\/dust\.svg['"]?\)/);
  const dust = await mf.dispatchFetch(origin + '/dust.svg');
  assert.equal(dust.status, 200);
  assert.match(dust.headers.get('Content-Type'), /^image\/svg\+xml/);
  assert.equal(await dust.text(), await readFile('public/dust.svg', 'utf8'));
});

test('会话检查返回实际设备模式，退出后不可继续写入', async (t) => {
  const mf = new Miniflare(options(config));
  t.after(() => mf.dispose());
  for (const personal of [false, true]) {
    const res = await call(mf, 'login', { password, personal });
    const cookie = res.headers.get('Set-Cookie').split(';')[0];
    const state = await call(mf, 'session', null, cookie);
    assert.match(state.headers.get('Cache-Control'), /no-store/);
    const info = await state.json();
    assert.equal(info.personal, personal);
    assert.equal(info.stage, 'test');
    assert.ok(info.remaining > (personal ? 29 * 86400 : 29 * 60) * 1000);
    assert.ok(info.remaining <= (personal ? 30 * 86400 : 30 * 60) * 1000);
    await call(mf, 'logout', {}, cookie);
    assert.equal((await (await call(mf, 'session', null, cookie)).json()).remaining, 0);
    const job = { text: '已退出', clientMessageId: crypto.randomUUID() };
    assert.equal((await call(mf, 'send', job, cookie)).status, 401);
  }
});

test('请求方式、格式和正文长度校验失败时不改动房间', async (t) => {
  const mf = new Miniflare(options(config));
  t.after(() => mf.dispose());
  const cookie = await login(mf);
  assert.equal((await call(mf, 'send', null, cookie)).status, 405);
  assert.equal((await call(mf, 'stream', null, cookie)).status, 426);
  for (const [type, body, status] of [
    ['text/plain', '{}', 415],
    ['application/json', '{', 400],
    ['application/json', '[]', 400],
  ]) {
    const res = await mf.dispatchFetch(origin + '/api/send', {
      method: 'POST',
      headers: { origin, cookie, 'Content-Type': type },
      body,
    });
    assert.equal(res.status, status);
  }
  const job = { text: '字'.repeat(10923), clientMessageId: crypto.randomUUID() };
  assert.equal((await call(mf, 'send', job, cookie)).status, 413);
  assert.deepEqual(await (await call(mf, 'messages', null, cookie)).json(), {
    rev: 0,
    messages: [],
  });
  job.text = '字'.repeat(10922) + 'ok';
  assert.equal((await call(mf, 'send', job, cookie)).status, 200);
  const snapshot = await (await call(mf, 'messages', null, cookie)).json();
  assert.equal(snapshot.rev, 1);
  assert.equal(snapshot.messages[0].text, job.text);
});
