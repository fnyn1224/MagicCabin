import { inbox, watchNew } from './unread.js';
import { language, tokenize } from './code.js';
const $ = (id) => document.getElementById(id);
const icons = {
  find: 'M17 17l5 5M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  sync: 'M20.5 4v5h-5M3.5 20v-5h5M20.5 9A9 9 0 0 0 3.4 9.5M3.5 15A9 9 0 0 0 20.6 14.5',
  settings:
    'M10 2h4l.6 2.5 1.8.8 2.2-1.4 2.8 2.8L20 9l.7 1.6L23 11v3l-2.5.5-.7 1.7 1.3 2.1-2.8 2.8-2.1-1.3-1.7.7L14 23h-4l-.5-2.5-1.7-.7-2.1 1.3-2.8-2.8 1.3-2.1-.7-1.7L1 14v-3l2.3-.4L4 9 2.6 6.7l2.8-2.8 2.2 1.4 1.8-.8ZM15.5 12.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  expand: 'M14 4h6v6M20 4l-6.5 6.5M10 20H4v-6M4 20l6.5-6.5',
  shrink: 'M20 10.5h-6.5V4M13.5 10.5 20 4M4 13.5h6.5V20M10.5 13.5 4 20',
  show: 'M2.5 14.1C6.4 5.6 17.6 5.6 21.5 14.1M8.3 9.1A4.25 4.25 0 1 0 15.7 9.1',
  hide: 'M2.5 8.5C7 16 17 16 21.5 8.5M6 12.3l-2 2.6M12 14.2v3.2M18 12.3l2 2.6',
  spark:
    'M10 3C11 9 12 10 18 11C12 12 11 13 10 20C9 13 8 12 2 11C8 10 9 9 10 3ZM19 2V7M16.5 4.5H21.5M19 16V21M16.5 18.5H21.5',
  more: 'M4 12h1m6 0h1m6 0h1',
  send: 'M3 3l18 9-18 9 3-9zM6 12h8',
  check: 'M4 13l5 5L20 6',
};
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg'),
    p = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', icons[name]);
  svg.append(p);
  return svg;
}
function node(tag, cls = '', text = '') {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}
function button(label, fn, cls = '', symbol) {
  const b = node('button', cls);
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.append(symbol ? icon(symbol) : label);
  b.onclick = fn;
  return b;
}
// Search wins over syntax color, even across token boundaries.
function highlight(el, text, query, lang = '') {
  const spans = lang ? tokenize(text, lang) : [];
  let cursor = 0,
    index = 0;
  function until(end) {
    while (index < spans.length && spans[index].start < end) {
      const t = spans[index];
      if (cursor < t.start) el.append(text.slice(cursor, t.start));
      const stop = Math.min(end, t.end);
      if (cursor < stop)
        el.append(node('span', 'tok-' + t.kind, text.slice(Math.max(t.start, cursor), stop)));
      cursor = Math.max(cursor, stop);
      if (t.end > end) return;
      index++;
    }
    if (cursor < end) el.append(text.slice(cursor, end));
    cursor = end;
  }
  if (query) {
    const pattern = new RegExp(query.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&'), 'giu');
    let count = 0;
    for (const match of text.matchAll(pattern)) {
      until(match.index);
      el.append(node('mark', '', match[0]));
      cursor = match.index + match[0].length;
      if (++count >= 1000) break;
    }
  }
  until(text.length);
}
let toastTimer;
function toast(text) {
  clearTimeout(toastTimer);
  $('notice').textContent = text;
  $('notice').hidden = false;
  toastTimer = setTimeout(() => ($('notice').hidden = true), 3100);
}
let current = null;
const msg = $('msg'),
  panel = $('panel'),
  flow = $('flow');
const isCurrent = (s) => current === s && !!s;
function read(k) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function save(s) {
  if (isCurrent(s) && s.personal)
    try {
      localStorage.setItem(
        'mc-prefs',
        JSON.stringify({ nick: $('nick').value, mode: s.mode, tag: s.tag }),
      );
    } catch {}
}
try {
  localStorage.removeItem('chat_token');
} catch {}
async function api(path, body, s = null) {
  const res = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    ...(body
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  if (s && !isCurrent(s)) throw Error('会话已结束');
  if (res.status === 401 && s) end(s, '登录已失效，请重新进入');
  const data = await res.json().catch(() => null);
  if (!res.ok || !data)
    throw Object.assign(Error(data?.error || '服务暂不可用'), { status: res.status });
  return data;
}
// A dialog's padding and its backdrop both target the dialog itself.
function onBackdrop(event) {
  if (event.target !== panel) return false;
  const { left, right, top, bottom } = panel.getBoundingClientRect();
  return (
    event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom
  );
}
let dismissOnBackdrop = false;
let startedOutside = false;
panel.addEventListener('pointerdown', (e) => {
  startedOutside = dismissOnBackdrop && e.isPrimary && e.button === 0 && onBackdrop(e);
});
panel.addEventListener('pointercancel', () => {
  startedOutside = false;
});
panel.addEventListener('click', (e) => {
  if (startedOutside && dismissOnBackdrop && onBackdrop(e)) panel.close();
  startedOutside = false;
});
function dialog(title, items, ok, submit, { danger = false, dismiss = !ok } = {}) {
  // A menu can replace itself with a confirmation while the same dialog stays open.
  startedOutside = false;
  dismissOnBackdrop = dismiss && !danger;
  $('heading').textContent = title;
  $('fields').replaceChildren(...items);
  $('ok').hidden = !ok;
  $('ok').textContent = ok || '';
  $('ok').classList.toggle('danger', danger);
  $('options').onsubmit = (e) => {
    e.preventDefault();
    if (ok) {
      panel.close();
      submit();
    }
  };
  if (!panel.open) panel.showModal();
  $('cancel').focus();
}
$('cancel').onclick = () => panel.close();
panel.addEventListener('close', () => {
  if (!panel.open) {
    $('fields').replaceChildren();
    $('options').onsubmit = null;
  }
});
function changeTag(s, item) {
  const input = node('input');
  input.maxLength = 20;
  input.placeholder = '留空清除标签';
  input.value = item ? item.tag : s.tag;
  input.setAttribute('aria-label', '标签名称');
  const options = node('div', 'choices');
  for (const t of new Set(s.rows.map((m) => m.tag).filter(Boolean)))
    options.append(button('#' + t, () => (input.value = t), 'pill'));
  dialog(
    item ? '编辑标签' : '发送标签',
    [input, options],
    '确定',
    () => {
      const tag = input.value.trim().replace(/^#/, '').trim();
      if (item) mutate(s, 'update-tag', { id: item.id, previous: item.tag, tag });
      else {
        setTag(s, tag);
        msg.focus();
      }
    },
    { dismiss: !item },
  );
  input.focus();
}
function setTag(s, tag) {
  s.tag = tag;
  $('tag').textContent = '#' + (tag || '标签');
  $('tag').title = tag ? '发送标签 #' + tag : '发送标签';
  save(s);
}
function importLegacy(s) {
  const secret = node('input');
  secret.type = 'password';
  secret.autocomplete = 'off';
  secret.required = true;
  secret.placeholder = '一次性迁移密钥';
  dialog(
    '导入旧 KV 记录？',
    ['请确认旧服务已停写，并已核对备份。只允许向未使用过的房间导入一次。', secret],
    '确认导入',
    async () => {
      const value = secret.value;
      secret.value = '';
      try {
        const result = await api('migrate', { secret: value }, s);
        s.canImport = false;
        toast('已核对并导入 ' + result.count + ' 条消息');
      } catch (e) {
        if (isCurrent(s)) toast(e.message);
      }
      sync(s);
    },
    { danger: true },
  );
}
function settings(s) {
  const label = node('label', '', '新消息显示方式'),
    select = node('select');
  for (const [v, t] of [
    ['sealed', '始终封印'],
    ['preview', '展示 5 秒后封印'],
    ['open', '持续展示新消息'],
  ])
    select.add(new Option(t, v));
  select.value = s.mode;
  select.onchange = () => {
    s.mode = select.value;
    sealAll(s);
    save(s);
  };
  label.append(select);
  const clear = button(
    '清空全部消息',
    () => {
      const rev = s.rev;
      dialog(
        '清空整个小屋？',
        ['将删除全部 ' + s.rows.length + ' 条消息，包括当前筛选之外的内容。无法撤销。'],
        '确认清空',
        () => mutate(s, 'clear', { rev }),
        { danger: true },
      );
    },
    'danger',
  );
  const readAll = button('全部标为已读', () => {
    panel.close();
    s.inbox.read(new Set(s.unread));
    toast('已全部标为已读');
  });
  readAll.id = 'readAll';
  readAll.disabled = !s.unread.size;
  clear.disabled = !s.rows.length;
  dialog('小屋设置', [
    label,
    node('small', '', s.personal ? '个人设备 · 保留本机偏好' : '临时设备 · 不保留本机偏好'),
    node('small', '', '封印仅用于防窥，正文未端到端加密。持有暗号的人均能修改或删除消息。'),
    readAll,
    ...(s.canImport ? [button('导入旧 KV 记录', () => importLegacy(s))] : []),
    clear,
    button('退出小屋', async () => {
      panel.close();
      sealAll(s);
      try {
        await api('logout', {}, s);
        end(s, '已退出');
      } catch {
        if (isCurrent(s)) toast('未能退出，请联网后重试');
      }
    }),
  ]);
}
async function mutate(s, action, body) {
  if (!isCurrent(s)) return;
  try {
    await api(action, body, s);
    toast('操作成功');
  } catch (e) {
    if (isCurrent(s)) toast(e.message || '操作未确认');
  }
  sync(s);
}
function format(s, item) {
  return s.formats.get(item.id) ?? language(item.text);
}
function more(s, item) {
  const code = format(s, item);
  dialog('消息操作', [
    ...(s.unread.has(item.id)
      ? [
          button('标为已读', () => {
            panel.close();
            s.inbox.read(new Set([item.id]));
          }),
        ]
      : []),
    button('编辑标签', () => changeTag(s, item)),
    button(code ? '按普通文本显示' : '按代码显示', () => {
      panel.close();
      s.formats.set(item.id, code ? '' : language(item.text) || '代码');
      const card = s.cards.get(item.id);
      if (card) renderBody(s, card);
      if (!s.open.has(item.id)) toast('显示方式已切换，查看时生效');
    }),
    button(
      '删除消息',
      () =>
        dialog(
          '删除这条消息？',
          ['所有设备都会移除这条消息，无法撤销。'],
          '删除',
          () => mutate(s, 'delete', { id: item.id }),
          { danger: true },
        ),
      'danger',
    ),
  ]);
}

function toggle(s, id, open, auto = false) {
  clearTimeout(s.timers.get(id));
  s.timers.delete(id);
  if (open) s.open.add(id);
  else {
    s.open.delete(id);
    s.long.delete(id);
  }
  const card = s.cards.get(id);
  if (card) renderBody(s, card);
  if (auto) {
    const hide = () => {
      if (!isCurrent(s)) return;
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed && s.cards.get(id)?.contains(selection.anchorNode))
        s.timers.set(id, setTimeout(hide, 500));
      else toggle(s, id, false);
    };
    s.timers.set(id, setTimeout(hide, 5000));
  }
}
function reveal(s, id) {
  toggle(s, id, true);
  s.inbox.read(new Set([id]));
}
function sealAll(s) {
  for (const id of [...s.open]) toggle(s, id, false);
}
async function copy(s, card, b) {
  b.disabled = true;
  try {
    await navigator.clipboard.writeText(card.item.text);
    if (!isCurrent(s)) return;
    s.inbox.read(new Set([card.item.id]));
    b.classList.add('done');
    b.replaceChildren(icon('check'), node('span', '', '已复制'));
    toast('正文已复制');
  } catch {
    if (!isCurrent(s) || !card.isConnected || document.hidden) return;
    if (s.open.has(card.item.id)) {
      s.long.add(card.item.id);
      renderBody(s, card);
      window.getSelection().selectAllChildren(card.querySelector('.body'));
      toast('剪贴板不可用，已选中正文，请手动复制');
    } else toast('浏览器禁止复制，请先展开再手动选取');
  } finally {
    setTimeout(() => {
      b.disabled = false;
      b.classList.remove('done');
      b.replaceChildren(icon('copy'), node('span', '', '复制'));
    }, 1300);
  }
}
function renderBody(s, card) {
  const { id, text } = card.item,
    open = s.open.has(id),
    wrap = card.lastElementChild;
  const eye = card.querySelector('.eye');
  eye.replaceChildren(icon(open ? 'show' : 'hide'));
  eye.title = open ? '重新封印' : '解封查看';
  eye.setAttribute('aria-label', eye.title);
  if (!open) {
    const cover = button('轻点解封', () => reveal(s, id), 'cover', 'spark');
    cover.append('轻点解封');
    wrap.replaceChildren(cover);
    return;
  }
  const lang = format(s, card.item);
  const el = node(lang ? 'pre' : 'div', 'body');
  if (lang) {
    const code = node('code');
    highlight(code, text, s.query, lang);
    el.append(code);
    const head = node('div', 'code-head line');
    const lineWrap = button('自动换行', () => {
      card.wrapped = !card.wrapped;
      renderBody(s, card);
      wrap.querySelector('.code-head button').focus({ preventScroll: true });
    });
    lineWrap.setAttribute('aria-pressed', String(!!card.wrapped));
    el.classList.toggle('wrapped', !!card.wrapped);
    el.tabIndex = 0;
    head.append(node('span', 'grow', '</>  ' + lang), lineWrap);
    const box = node('div', 'code-block');
    box.append(head, el);
    wrap.replaceChildren(box);
  } else {
    highlight(el, text, s.query);
    wrap.replaceChildren(el);
  }
  if (text.length > 360 || text.split('\n').length > 8 || el.scrollHeight > 235) {
    const expanded = s.long.has(id);
    el.classList.toggle('folded', !expanded);
    wrap.append(
      button(expanded ? '收起' : '展开全文', () => {
        if (expanded) s.long.delete(id);
        else s.long.add(id);
        // Expanding a preview changes the layout, not its auto-seal deadline.
        renderBody(s, card);
      }),
    );
  }
}
function makeCard(s, item) {
  const card = node('article', 'card'),
    line = node('div', 'line'),
    actions = node('div', 'actions line');
  card.item = item;
  const eye = button(
    '查看',
    () => (s.open.has(item.id) ? toggle(s, item.id, false) : reveal(s, item.id)),
    'eye',
  );
  const b = button('复制正文', () => copy(s, card, b), 'copy', 'copy');
  b.append(node('span', '', '复制'));
  actions.append(
    eye,
    b,
    button('更多操作', () => more(s, card.item), '', 'more'),
  );
  line.append(node('span', 'avatar', [...item.nick][0] || '✦'), node('div', 'meta grow'), actions);
  card.append(line, node('div'));
  return card;
}
function pill(t, fn, query = '') {
  const label = '#' + t;
  const b = button(label, fn, 'pill');
  if (query) {
    // Keep inline highlights together inside the flex button.
    const content = node('span');
    highlight(content, label, query);
    b.replaceChildren(content);
  }
  b.dataset.t = String([...t].reduce((a, c) => a + c.codePointAt(0), 0) % 5);
  return b;
}
function timeText(t) {
  const d = new Date(t),
    now = new Date(),
    yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  const date =
    d.toDateString() === now.toDateString()
      ? '今天'
      : d.toDateString() === yesterday.toDateString()
        ? '昨天'
        : d.toLocaleDateString('zh-CN');
  return date + ' ' + d.toTimeString().slice(0, 5);
}
function draw(s) {
  const tags = [...new Set(s.rows.map((x) => x.tag).filter(Boolean))];
  if (!tags.includes(s.filter)) s.filter = '';
  const choose = (t) => {
    s.filter = t;
    draw(s);
    flow.scrollTop = 0;
  };
  const filters = $('filters'),
    left = filters.scrollLeft;
  filters.replaceChildren(
    ...['', ...tags].map((t) => {
      const b = t ? pill(t, () => choose(t)) : button('全部', () => choose(''), 'pill');
      b.classList.toggle('selected', s.filter === t);
      return b;
    }),
  );
  filters.scrollLeft = left;
  const list = $('list'),
    visible = new Set(),
    query = s.query.toLowerCase();
  let cursor = list.firstElementChild;
  for (const m of s.rows) {
    if (
      (s.filter && m.tag !== s.filter) ||
      ![m.text, m.nick, m.tag].some((v) => v.toLowerCase().includes(query))
    )
      continue;
    visible.add(m.id);
    const card = s.cards.get(m.id) || makeCard(s, m);
    s.cards.set(m.id, card);
    if (cursor !== card) list.insertBefore(card, cursor);
    cursor = card.nextElementSibling;
    const changed = card.query !== s.query || card.item.text !== m.text;
    card.item = m;
    card.query = s.query;
    const meta = card.querySelector('.meta'),
      nick = node('b');
    highlight(nick, m.nick, s.query);
    const time = node('time', '', timeText(m.timestamp));
    time.title = new Date(m.timestamp).toLocaleString();
    const stamp = node('span', 'stamp');
    stamp.append(time);
    meta.replaceChildren(nick, stamp);
    showBadge(s, card);
    if (m.tag) {
      const t = pill(
        m.tag,
        () => {
          setTag(s, m.tag);
          msg.focus();
        },
        s.query,
      );
      meta.append(t);
    }
    if (changed) renderBody(s, card);
  }
  for (const [id, c] of s.cards)
    if (!visible.has(id)) {
      c.remove();
      s.cards.delete(id);
    }
  $('empty').hidden = !!visible.size;
  $('empty').textContent = s.rows.length ? '没有匹配的咒语' : '✨ 这里还没有咒语';
  s.watcher.refresh();
}
function showBadge(s, card) {
  const id = card.item.id;
  const fresh = s.fresh.has(id);
  const avatar = card.querySelector('.avatar');
  const stamp = card.querySelector('.stamp');
  const existing = stamp.querySelector('.new-badge');
  if (!fresh) existing?.remove();
  if (fresh && !existing) {
    const badge = node('span', 'new-badge', 'NEW');
    badge.setAttribute('aria-label', '新消息，未读');
    stamp.append(badge);
  }
  const dot = avatar.querySelector('.unread-dot');
  if (s.unread.has(id) && !fresh) {
    if (!dot) {
      const mark = node('span', 'unread-dot');
      mark.title = '未读';
      mark.setAttribute('role', 'img');
      mark.setAttribute('aria-label', '未读');
      avatar.append(mark);
    }
  } else dot?.remove();
}
function tabCount(count) {
  const title = count ? '(' + count + ') MagicCabin' : 'MagicCabin';
  if (document.title !== title) document.title = title;
  const favicon = $('favicon');
  const href = count ? '/favicon-unread.svg' : '/favicon.svg';
  if (favicon.getAttribute('href') !== href) favicon.setAttribute('href', href);
}
function updateUnread(s, state) {
  if (!isCurrent(s)) return;
  const ids = new Set(s.rows.map((m) => m.id));
  s.fresh = new Set(state.fresh.filter((id) => ids.has(id)));
  s.unread = new Set([...s.fresh, ...state.dots.filter((id) => ids.has(id))]);
  tabCount(s.unread.size);
  if ($('readAll')) $('readAll').disabled = !s.unread.size;
  for (const card of s.cards.values()) showBadge(s, card);
  s.watcher.refresh();
}
function status(s) {
  if (!isCurrent(s)) return;
  const offline = !navigator.onLine || s.failedRead;
  $('state').textContent = offline
    ? '同步失败'
    : s.live
      ? '已连接'
      : s.attempt >= 3
        ? '定时同步'
        : '连接中';
  $('sync').className = offline ? 'offline' : s.live ? 'live' : '';
  $('sync').title = $('state').textContent + ' · 点击同步';
}
function apply(s, data) {
  if (!data.messages || data.rev <= s.rev) return;
  const before = new Set(s.rows.map((m) => m.id)),
    ids = new Set(data.messages.map((m) => m.id));
  for (const id of s.formats.keys()) if (!ids.has(id)) s.formats.delete(id);
  for (const id of s.open) if (!ids.has(id)) toggle(s, id, false);
  const fresh = s.rev < 0 ? [] : data.messages.filter((m) => !before.has(m.id));
  const top = flow.scrollTop < 30;
  const known = { rev: s.rev, ids: before };
  s.rows = data.messages;
  s.rev = data.rev;
  draw(s);
  s.inbox.sync(data, s.own, known);
  if (s.rev > 0) s.canImport = false;
  if (!s.rows.length) $('new').hidden = true;
  if (!fresh.length) return;
  if (!document.hidden && s.mode !== 'sealed') {
    for (const m of fresh) toggle(s, m.id, true, s.mode === 'preview');
  }
  if (top) flow.scrollTop = 0;
  else if (fresh.some((m) => !s.own.has(m.id))) $('new').hidden = false;
}
async function sync(s, manual = false) {
  if (!isCurrent(s)) return;
  if (s.sending) return;
  if (s.busy) {
    s.again = true;
    return;
  }
  s.busy = true;
  try {
    do {
      s.again = false;
      const data = await api('messages?since=' + s.rev, null, s);
      if (!isCurrent(s)) return;
      apply(s, data);
      s.failedRead = false;
      if (manual) toast('已同步');
    } while (s.again);
  } catch {
    if (!isCurrent(s)) return;
    s.failedRead = true;
    if (s.rev < 0) $('empty').textContent = '同步失败，点击顶部刷新重试';
    if (manual) toast('同步失败，请重试');
  } finally {
    s.busy = false;
    status(s);
  }
}
function connect(s) {
  if (!isCurrent(s) || s.ws) return;
  clearTimeout(s.reconnect);
  let ws;
  function lost() {
    if (!isCurrent(s) || s.ws !== ws) return;
    s.ws = null;
    s.live = false;
    s.attempt++;
    status(s);
    const wait = Math.min(30000, 1000 * 2 ** Math.min(s.attempt - 1, 5)) + Math.random() * 900;
    s.reconnect = setTimeout(() => connect(s), wait);
  }
  try {
    ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/api/stream');
  } catch {
    ws = null;
    lost();
    return;
  }
  s.ws = ws;
  s.last = Date.now();
  ws.onmessage = (e) => {
    if (!isCurrent(s) || s.ws !== ws) return;
    s.last = Date.now();
    if (e.data === 'pong') return;
    const { rev } = JSON.parse(e.data),
      first = !s.live;
    s.live = true;
    s.attempt = 0;
    status(s);
    if (first || rev > s.rev) sync(s);
  };
  ws.onclose = (e) => {
    if (!isCurrent(s) || s.ws !== ws) return;
    if (e.code === 4001) {
      end(s, '登录已失效');
      return;
    }
    lost();
  };
  ws.onerror = () => ws.close();
}
function tick(s) {
  if (!isCurrent(s)) return;
  if (Date.now() >= s.deadline) {
    end(s, '登录已到期');
    return;
  }
  if (document.hidden) return;
  if (s.ws && Date.now() - s.last > 55000) {
    const old = s.ws;
    s.ws = null;
    s.live = false;
    old.close();
    connect(s);
    sync(s);
  } else if (s.ws?.readyState === 1) s.ws.send('ping');
  if (s.failedRead || (!s.live && s.attempt >= 3)) sync(s);
}
function resize() {
  msg.style.height = ''; // field-sizing handles modern browsers
  if (!CSS.supports('field-sizing', 'content') && !msg.classList.contains('large')) {
    msg.style.height = 'auto';
    msg.style.height = Math.min(msg.scrollHeight, 136) + 'px';
  }
}
function setExpanded(big) {
  const control = $('expand');
  msg.classList.toggle('large', big);
  control.title = big ? '收起输入框' : '展开输入框';
  control.setAttribute('aria-label', control.title);
  control.setAttribute('aria-expanded', String(big));
  control.replaceChildren(icon(big ? 'shrink' : 'expand'));
  resize();
}
function begin(info) {
  const s = (current = {
    rev: -1,
    canImport: info.canImport,
    rows: [],
    cards: new Map(),
    formats: new Map(),
    open: new Set(),
    long: new Set(),
    timers: new Map(),
    own: new Set(),
    query: '',
    filter: '',
    ws: null,
    attempt: 0,
    unread: new Set(),
    fresh: new Set(),
    draft: 0,
    personal: info.personal,
    deadline: Date.now() + info.remaining,
  });
  let prefs = {};
  if (s.personal)
    try {
      prefs = JSON.parse(read('mc-prefs')) || {};
    } catch {}
  $('nick').value = (
    prefs.nick ||
    (s.personal && read('chat_nick')) ||
    '小巫师_' + Math.floor(Math.random() * 900 + 100)
  ).slice(0, 20);
  s.mode = prefs.mode || 'sealed';
  s.inbox = inbox(
    s.personal,
    (state) => updateUnread(s, state),
    () => toast('未读状态暂时仅保留在当前页面'),
  );
  s.watcher = watchNew(flow, panel, s);
  setTag(s, prefs.tag || '');
  $('entry').hidden = true;
  $('entry').replaceChildren();
  $('room').hidden = $('tools').hidden = false;
  setExpanded(false);
  $('stage').hidden = info.stage !== 'test';
  $('empty').hidden = false;
  $('empty').textContent = '同步中…';
  flow.scrollTop = 0;
  status(s);
  connect(s);
  sync(s);
  s.tick = setInterval(() => tick(s), 20000);
  if (info.remaining <= 2147483647)
    s.expiry = setTimeout(() => end(s, '登录已到期'), info.remaining);
}
function end(s, why) {
  if (!isCurrent(s)) return;
  current = null;
  s.watcher.close();
  s.inbox.close();
  clearInterval(s.tick);
  clearTimeout(s.expiry);
  clearTimeout(s.reconnect);
  for (const timer of s.timers.values()) clearTimeout(timer);
  s.ws?.close();
  panel.close();
  $('fields').replaceChildren();
  $('options').onsubmit = null;
  $('list').replaceChildren();
  $('filters').replaceChildren();
  for (const id of ['msg', 'search', 'nick']) $(id).value = '';
  $('tag').textContent = '#标签';
  $('tag').removeAttribute('title');
  setExpanded(false);
  $('tools').hidden =
    $('room').hidden =
    $('failed').hidden =
    $('new').hidden =
    $('searchbar').hidden =
      true;
  $('send').disabled = false;
  tabCount(0);
  showLogin(why);
}
async function send(s, job) {
  if (!isCurrent(s) || s.sending || (s.pending && !job)) return;
  if (job?.until && Date.now() >= job.until) {
    toast('已超过安全重试期限，请核对记录后重新发送');
    return;
  }
  if (!job) {
    if (!msg.value.trim()) return;
    if (new TextEncoder().encode(msg.value).length > 32768)
      return toast('正文超过 32 KiB，请分段发送');
    job = {
      draft: s.draft,
      body: {
        text: msg.value,
        nick: $('nick').value,
        tag: s.tag,
        clientMessageId: crypto.randomUUID(),
      },
    };
  }
  s.sending = true;
  $('send').disabled = $('retry').disabled = true;
  try {
    const result = await api('send', job.body, s);
    if (!isCurrent(s)) return;
    s.own.add(result.id);
    // A second tab or a lost response can deliver the snapshot before this acknowledgement.
    if (s.personal || s.unread.has(result.id)) s.inbox.read(new Set([result.id]));
    if (s.own.size > 500) s.own.delete(s.own.values().next().value);
    s.pending = null;
    $('failed').hidden = true;
    if (s.draft === job.draft && msg.value === job.body.text) {
      msg.value = '';
      setExpanded(false);
    }
    toast(
      result.repeated
        ? '这条消息已提交过'
        : (s.filter && s.filter !== job.body.tag) || s.query
          ? '已发送，当前有筛选条件'
          : '已发送',
    );
  } catch (e) {
    if (!isCurrent(s)) return;
    if (e.status >= 400 && e.status < 500) toast(e.message);
    else {
      job.until ??= Date.now() + 23 * 3600000;
      s.pending = job;
      $('failed').hidden = false;
      toast('请先核对列表，重试不会重复发送');
    }
  } finally {
    s.sending = false;
    sync(s);
    if (isCurrent(s)) {
      $('send').disabled = !!s.pending;
      $('retry').disabled = false;
    }
  }
}
$('retry').onclick = () => send(current, current.pending);
$('dismiss').onclick = () => {
  if (!current.sending) {
    current.pending = null;
    $('failed').hidden = true;
    $('send').disabled = false;
  }
};
// Keep password fields out of the live document until the server requests login.
function showLogin(reason = '') {
  $('entry').replaceChildren($('loginForm').content.cloneNode(true));
  $('error').textContent = reason;
  $('login').onsubmit = login;
  $('entry').hidden = false;
}
async function login(e) {
  e.preventDefault();
  const submit = $('enter');
  if (submit.disabled) return;
  submit.disabled = true;
  $('error').textContent = '';
  try {
    await api('login', {
      password: $('password').value,
      personal: $('personal').checked,
    });
    // Keep the login screen if cookies are blocked by the browser.
    const check = await api('session');
    if (!check.remaining) throw Error('无法保持登录，请允许本站 Cookie');
    $('password').value = '';
    begin(check);
  } catch (e) {
    $('error').textContent = e.message;
  } finally {
    submit.disabled = false;
  }
}
$('send').append(icon('send'));
$('send').onclick = () => send(current);
$('new').onclick = () => {
  flow.scrollTop = 0;
  $('new').hidden = true;
};
flow.onscroll = () => {
  if (flow.scrollTop < 30) $('new').hidden = true;
};
$('nick').onchange = () => save(current);
$('tag').onclick = () => changeTag(current);
$('settings').append(icon('settings'));
$('settings').onclick = () => settings(current);
$('seal').onclick = () => {
  sealAll(current);
  toast('已全部封印');
};
$('expand').onclick = () => {
  setExpanded(!msg.classList.contains('large'));
  msg.focus();
};
$('sync').append(icon('sync'));
$('sync').onclick = () => {
  connect(current);
  sync(current, true);
};
$('find').append(icon('find'));
$('find').onclick = () => {
  $('searchbar').hidden = !$('searchbar').hidden;
  if ($('searchbar').hidden) {
    $('search').value = '';
    current.query = '';
    draw(current);
  } else $('search').focus();
};
$('search').oninput = (e) => {
  current.query = e.target.value.trim();
  draw(current);
};
msg.oninput = () => {
  current.draft++;
  resize();
};
if (!CSS.supports('field-sizing', 'content'))
  window.addEventListener('resize', () => {
    if (current) resize();
  });
msg.onkeydown = (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) {
    e.preventDefault();
    if (!e.repeat) send(current);
  }
};
function resume() {
  const s = current;
  if (!s || document.hidden) return;
  if (Date.now() >= s.deadline) return end(s, '登录已到期');
  s.watcher.refresh();
  if (s.ws && Date.now() - s.last > 55000) {
    const old = s.ws;
    s.ws = null;
    s.live = false;
    old.close();
  }
  connect(s);
  sync(s);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && current) {
    sealAll(current);
    panel.close();
  } else resume();
});
window.addEventListener('online', resume);
window.addEventListener('focus', resume);
window.addEventListener('offline', () => {
  if (current) status(current);
});
window.addEventListener('pagehide', () => {
  if (current) sealAll(current);
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) resume();
});
async function restoreSession() {
  const retry = $('retrySession');
  retry.hidden = true;
  $('sessionStatus').textContent = '正在连接小屋…';
  let info;
  try {
    info = await api('session');
    if (!Number.isFinite(info.remaining)) throw Error('无法确认登录状态');
  } catch (e) {
    $('sessionStatus').textContent = e.status ? e.message : '无法确认登录状态，请检查网络后重试';
    retry.hidden = false;
    return;
  }
  $('stage').hidden = info.stage !== 'test';
  if (info.remaining > 0) begin(info);
  else showLogin();
}
$('retrySession').onclick = restoreSession;
restoreSession();
