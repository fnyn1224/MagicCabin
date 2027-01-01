// Optional real-browser checks. Use only an ephemeral local Worker and synthetic messages.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');
const { chromium } = require('playwright-core');

async function room(t, width, blockSocket = false) {
  const password = crypto.randomUUID();
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: 'dist/index.js',
      compatibilityDate: '2026-05-01',
      host: '127.0.0.1',
      port: 0,
      durableObjects: { ROOM: { className: 'Cabin', useSQLite: true } },
      bindings: { STAGE: 'test', CHAT_PASSWORD: password, MAX_MESSAGES: '100' },
    }),
  );
  t.after(() => mf.dispose());
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  const errors = [];
  t.after(async () => {
    await browser.close();
    assert.deepEqual(errors, []);
  });
  const page = await browser.newPage({
    viewport: { width, height: 820 },
    isMobile: width < 500,
    hasTouch: width < 500,
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(6000);
  if (blockSocket)
    await page.addInitScript(() => {
      window.NativeSocket = window.WebSocket;
      window.WebSocket = class {
        constructor() {
          throw Error('unavailable');
        }
      };
    });
  await page.goto(String(await mf.ready));
  await page.fill('#password', password);
  await page.click('#enter');
  await page.waitForSelector('#room');
  return page;
}

for (const width of [1200, 390, 320])
  test('弹窗外点取消、草稿保护、确认操作隔离 ' + width, async (t) => {
    const p = await room(t, width);
    const outside = () => (width < 500 ? p.touchscreen.tap(6, 38) : p.mouse.click(6, 38));
    const panel = p.locator('#panel');
    const visible = async () => assert.ok(await panel.isVisible());
    const closed = async () => panel.waitFor({ state: 'hidden' });
    const more = () => p.getByTitle('更多操作').click();
    await p.click('#tag');
    await p.fill('#fields input', '# TT');
    await p.click('#ok');
    await p.fill('#msg', '测试消息');
    await p.click('#send');
    await p.waitForSelector('article .pill');
    assert.equal(await p.textContent('article .pill'), '#TT');
    await p.fill('#msg', '未发送的草稿');
    await p.click('#tag');
    await p.fill('#fields input', '不保存');
    const box = await panel.boundingBox();
    await p.mouse.click(box.x + 8, box.y + 8);
    await visible();
    await p.mouse.down();
    await p.mouse.move(5, 25);
    await p.mouse.up();
    await visible();
    await outside();
    await closed();
    assert.equal(await p.textContent('#tag'), '#TT');
    assert.equal(await p.inputValue('#msg'), '未发送的草稿');
    await p.click('#tag');
    assert.equal(await p.inputValue('#fields input'), 'TT');
    await p.fill('#fields input', '取消');
    await p.keyboard.press('Escape');
    await closed();
    await more();
    await outside();
    await closed();
    for (const text of ['编辑标签', '删除消息', '清空全部消息']) {
      if (text === '清空全部消息') await p.click('#settings');
      else await more();
      await p.getByText(text, { exact: true }).click();
      await outside();
      await visible();
      await p.click('#cancel');
    }
    await p.click('#settings');
    await outside();
    await closed();
    assert.equal(await p.textContent('#tag'), '#TT');
    assert.equal(await p.locator('article').count(), 1);
  });

test('长消息展开与手动复制不取消预览回封', async (t) => {
  const p = await room(t, 390);
  await p.click('#settings');
  await p.selectOption('#fields select', 'preview');
  await p.click('#cancel');
  await p.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw Error('denied');
    };
  });
  await p.fill('#msg', '测试'.repeat(240));
  await p.click('#send');
  await p.getByText('展开全文', { exact: true }).click();
  await p.fill('#msg', '手动复制');
  await p.click('#send');
  await p.waitForSelector('article:nth-child(2) .body');
  const first = p.locator('article').first();
  await first.locator('.copy').click();
  await p.waitForFunction(() => getSelection().toString() === '手动复制');
  await p.waitForSelector('article:nth-child(2) .cover', { timeout: 7500 });
  assert.equal(await first.locator('.body').textContent(), '手动复制');
  await p.evaluate(() => getSelection().removeAllRanges());
  await first.locator('.cover').waitFor({ timeout: 2000 });
});

test('无法创建实时连接时进入定时同步并能恢复', async (t) => {
  const p = await room(t, 1200, true);
  await p.waitForFunction(() => document.querySelector('#state').textContent === '定时同步', null, {
    timeout: 8000,
  });
  // Send outside the UI so the sender's immediate sync cannot satisfy this check.
  const status = await p.evaluate(async () => {
    const res = await fetch('/api/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientMessageId: crypto.randomUUID(), text: '定时接收' }),
    });
    return res.status;
  });
  assert.equal(status, 200);
  await p.waitForSelector('article .cover', { timeout: 24000 });
  await p.evaluate(() => {
    window.WebSocket = window.NativeSocket;
  });
  await p.click('#sync');
  await p.waitForFunction(() => document.querySelector('#state').textContent === '已连接');
  await p.reload();
  await p.waitForSelector('#room');
  assert.equal(await p.locator('#password').count(), 0);
});
