import { DurableObject } from 'cloudflare:workers';
import { Store, requireThat } from './store.js';

const cookie = '__Host-mc_session';
const encode = (s) => new TextEncoder().encode(s);
const digest = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', encode(s)));
const hex = (arr) => Array.from(arr, (x) => x.toString(16).padStart(2, '0')).join('');
const matches = async (a, b) => crypto.subtle.timingSafeEqual(await digest(a), await digest(b));
const reply = (body, status = 200, session) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      ...(session
        ? {
            'Set-Cookie':
              cookie +
              '=' +
              session.token +
              '; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=' +
              session.ttl,
          }
        : {}),
    },
  });
async function readBody(req) {
  const max = 256 * 1024;
  requireThat(Number(req.headers.get('content-length')) <= max, '请求过大', 413);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let str = '',
    size = 0;
  try {
    for await (const chunk of req.body) {
      size += chunk.byteLength;
      requireThat(size <= max, '请求过大', 413);
      str += decoder.decode(chunk, { stream: true });
    }
    const obj = JSON.parse(str + decoder.decode());
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
  } catch (e) {
    if (e.status) throw e;
  }
  requireThat(false, '请求格式错误');
}

export class Cabin extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.db = new Store(ctx.storage, env.MAX_MESSAGES);
    this.q = this.db.query;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async sessionKey(token) {
    return hex(await digest(JSON.stringify([this.env.STAGE, this.env.CHAT_PASSWORD, token])));
  }
  closeSession(key) {
    for (const ws of this.ctx.getWebSockets(key)) {
      try {
        ws.close(4001, 'session ended');
      } catch {}
    }
  }
  async login(req, body) {
    const bucket = hex(await digest(req.headers.get('CF-Connecting-IP') || 'local'));
    const now = Date.now();
    this.q('DELETE FROM attempts WHERE expires<=?', now);
    const failures = this.q('SELECT count FROM attempts WHERE key=?', bucket)[0]?.count || 0;
    requireThat(failures < 8, '尝试次数过多，稍后重试', 429);
    this.q(
      'INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1',
      bucket,
      now + 300000,
    );
    requireThat(
      typeof body.password === 'string' && (await matches(body.password, this.env.CHAT_PASSWORD)),
      '暗号错误',
      401,
    );
    this.q('DELETE FROM attempts WHERE key=?', bucket);
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    const key = await this.sessionKey(token);
    const ttl = body.personal === true ? 2592000 : 1800;
    const expires = Date.now() + ttl * 1000;
    this.q('DELETE FROM sessions WHERE expires<=?', Date.now());
    this.q('INSERT INTO sessions VALUES (?,?,?)', key, expires, Number(body.personal === true));
    return reply(
      {
        remaining: ttl * 1000,
        canImport: !!this.env.LEGACY && !this.db.meta().rev,
        personal: body.personal === true,
        stage: this.env.STAGE,
      },
      200,
      { token, ttl },
    );
  }
  notify(rev) {
    // Only a revision crosses the socket. Every content read rechecks the session.
    const data = JSON.stringify({ rev });
    for (const ws of this.ctx.getWebSockets()) {
      try {
        if (ws.deserializeAttachment()?.expires > Date.now()) ws.send(data);
        else ws.close(4001, 'expired');
      } catch {
        try {
          ws.close(1011, 'reconnect');
        } catch {}
      }
    }
  }
  connect(key, expires) {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [key]);
    server.serializeAttachment({ expires });
    server.send(JSON.stringify({ rev: this.db.meta().rev }));
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws) {
    ws.close(1008, 'read only');
  }
  webSocketClose(ws, code) {
    try {
      ws.close(code === 1000 ? 1000 : 1001);
    } catch {}
  }
  webSocketError(ws) {
    try {
      ws.close(1011);
    } catch {}
  }
  async fetch(req) {
    try {
      const url = new URL(req.url),
        action = url.pathname.slice(5);
      const body = req.method === 'POST' ? await readBody(req) : {};
      if (action === 'login') return await this.login(req, body);
      const token = req.headers
        .get('Cookie')
        ?.match(/(?:^|;\s*)__Host-mc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
      const key = token ? await this.sessionKey(token) : '';
      const session = key && this.q('SELECT expires,personal FROM sessions WHERE key=?', key)[0];
      const expires = session?.expires;
      if (action === 'logout') {
        if (key) {
          this.q('DELETE FROM sessions WHERE key=?', key);
          this.closeSession(key);
        }
        return reply({ ok: true }, 200, { token: '', ttl: 0 });
      }
      if (action === 'session')
        return reply({
          canImport: !!expires && !!this.env.LEGACY && !this.db.meta().rev,
          stage: this.env.STAGE,
          remaining: expires > Date.now() ? expires - Date.now() : 0,
          personal: !!session?.personal,
        });
      requireThat(expires > Date.now(), '请重新登录', 401);
      if (action === 'stream') {
        requireThat(this.ctx.getWebSockets(key).length < 12, '打开的页面过多', 429);
        return this.connect(key, expires);
      }
      if (action === 'messages') return reply(this.db.snapshot(url.searchParams.get('since')));
      let result;
      if (action === 'migrate') {
        requireThat(
          this.env.LEGACY &&
            this.env.MIGRATION_SECRET &&
            typeof body.secret === 'string' &&
            (await matches(body.secret, this.env.MIGRATION_SECRET)),
          '迁移未授权',
          403,
        );
        const rows = await this.env.LEGACY.get('msgs', 'json');
        requireThat(
          this.q('SELECT expires FROM sessions WHERE key=?', key)[0]?.expires > Date.now(),
          '请重新登录',
          401,
        );
        result = this.db.importLegacy(rows);
      } else {
        requireThat(['send', 'delete', 'update-tag', 'clear'].includes(action), '接口不存在', 404);
        requireThat(!this.env.LEGACY || this.db.meta().imported, '等待旧记录迁移，写入已暂停', 409);
        result = this.db.write(action, body);
      }
      if (!result.repeated) this.notify(result.rev);
      return reply(result);
    } catch (e) {
      return e.status
        ? reply({ error: e.message }, e.status)
        : reply({ error: '服务异常，请同步后重试' }, 500);
    }
  }
}
