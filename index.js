import assets from './src/assets.generated.js';
export { Cabin } from './src/cabin.js';

const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'self'; connect-src 'self' wss:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'clipboard-write=(self), camera=(), microphone=()',
};
export default {
  async fetch(req, env) {
    const { pathname, origin } = new URL(req.url);
    if (!pathname.startsWith('/api/')) {
      const asset = Object.hasOwn(assets, pathname) && assets[pathname];
      if (!asset || !['GET', 'HEAD'].includes(req.method)) return new Response(null, { status: 404 });
      return new Response(req.method === 'HEAD' ? null : asset[1], {
        headers: { ...headers, 'Content-Type': asset[0] },
      });
    }
    const error = (status, error) => Response.json({ error }, { status, headers });
    if (!env.CHAT_PASSWORD?.trim()) return error(503, '请先配置 Worker 的 CHAT_PASSWORD Secret');
    const stream = pathname === '/api/stream';
    const method = ['/api/messages', '/api/session', '/api/stream'].includes(pathname) ? 'GET' : 'POST';
    if (req.method !== method) return error(405, '请求方式错误');
    if (stream && req.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return error(426, '需要实时连接');
    if ((method === 'POST' || stream) && req.headers.get('Origin') !== origin)
      return error(403, '来源无效');
    if (method === 'POST' && req.headers.get('Content-Type')?.split(';')[0] !== 'application/json')
      return error(415, '需要 JSON');
    try {
      return await env.ROOM.getByName('single-room-v1').fetch(req);
    } catch {
      return error(503, '房间暂不可用，稍后重试');
    }
  },
};
