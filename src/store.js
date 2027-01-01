export function requireThat(ok, error, status = 400) {
  if (!ok) throw Object.assign(new Error(error), { status });
}
const bytes = (value) => new TextEncoder().encode(value).length;
function field(value, limit) {
  requireThat(typeof value === 'string' && [...value].length <= limit, '字段类型或长度不符');
  return value;
}
function validate(message, legacy = false) {
  requireThat(message && typeof message.text === 'string' && message.text.trim(), '正文不能为空');
  requireThat(bytes(message.text) <= 32768, '正文超过 32 KiB，请分段发送', 413);
  const nick = field(message.nick ?? '', 20);
  const tag = field(message.tag ?? '', 20);
  return [legacy ? nick : nick.trim() || '小巫师', message.text, legacy ? tag : tag.trim()];
}
export class Store {
  constructor(storage, limit = '100') {
    this.storage = storage;
    this.limit = Number(limit);
    requireThat(
      Number.isInteger(this.limit) && this.limit > 0 && this.limit <= 500,
      '保留数量配置错误',
      503,
    );
    this.query = (sql, ...args) => [...storage.sql.exec(sql, ...args)];
    this.query(`CREATE TABLE IF NOT EXISTS meta (k INTEGER PRIMARY KEY, rev INTEGER, imported INTEGER);
      INSERT OR IGNORE INTO meta VALUES(1,0,0);
      CREATE TABLE IF NOT EXISTS messages (
        seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE, nick TEXT, text TEXT, tag TEXT, timestamp INTEGER
      );
      CREATE TABLE IF NOT EXISTS receipts (key TEXT PRIMARY KEY, id TEXT, expires INTEGER);
      CREATE INDEX IF NOT EXISTS receipt_ttl ON receipts(expires);
      CREATE TABLE IF NOT EXISTS sessions (key TEXT PRIMARY KEY, expires INTEGER, personal INTEGER);
      CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, count INTEGER, expires INTEGER)`);
  }
  meta() {
    return this.query('SELECT rev,imported FROM meta WHERE k=1')[0];
  }
  list() {
    return this.query(
      'SELECT id,nick,text,tag,timestamp FROM messages ORDER BY seq DESC LIMIT ?',
      this.limit,
    );
  }
  snapshot(since) {
    const { rev } = this.meta();
    return since === String(rev) ? { rev } : { rev, messages: this.list() };
  }
  write(action, body, now = Date.now()) {
    return this.storage.transactionSync(() => {
      const q = this.query;
      let id = body.id;
      if (action === 'send') {
        const args = validate(body);
        const key = body.clientMessageId;
        requireThat(typeof key === 'string' && /^[a-f0-9-]{36}$/i.test(key), '缺少发送编号');
        q('DELETE FROM receipts WHERE expires<=?', now);
        const done = q('SELECT id FROM receipts WHERE key=?', key)[0];
        if (done) return { rev: this.meta().rev, id: done.id, repeated: true };
        id = crypto.randomUUID();
        q('INSERT INTO messages(id,nick,text,tag,timestamp) VALUES(?,?,?,?,?)', id, ...args, now);
        q('INSERT INTO receipts VALUES(?,?,?)', key, id, now + 86400000);
        q(
          'DELETE FROM messages WHERE seq < (SELECT seq FROM messages ORDER BY seq DESC LIMIT 1 OFFSET ?)',
          this.limit - 1,
        );
      } else if (action === 'clear') {
        requireThat(body.rev === this.meta().rev, '消息已变化，刷新后再确认清空', 409);
        q('DELETE FROM messages');
      } else {
        field(id, 128);
        const item = q('SELECT tag FROM messages WHERE id=?', id)[0];
        requireThat(item, '消息已不存在', 404);
        if (action === 'delete') q('DELETE FROM messages WHERE id=?', id);
        else {
          requireThat(action === 'update-tag', '不支持的操作');
          requireThat(body.previous === item.tag, '标签已被修改，请同步后重试', 409);
          q('UPDATE messages SET tag=? WHERE id=?', field(body.tag, 20).trim(), id);
        }
      }
      const [{ rev }] = q('UPDATE meta SET rev=rev+1 WHERE k=1 RETURNING rev');
      return { id, rev };
    });
  }
  importLegacy(rows) {
    requireThat(
      Array.isArray(rows) && rows.length > 0 && rows.length <= this.limit,
      '旧记录为空或超过上限',
    );
    return this.storage.transactionSync(() => {
      requireThat(
        !this.meta().rev && !this.meta().imported && !this.list().length,
        '房间已使用，禁止覆盖',
        409,
      );
      const ids = new Set();
      for (const m of rows) {
        const args = validate(m, true);
        requireThat(
          typeof m.id === 'string' &&
            m.id.length &&
            m.id.length <= 128 &&
            !ids.has(m.id) &&
            Number.isSafeInteger(m.timestamp) &&
            m.timestamp > 0,
          '无效或重复的旧记录',
        );
        ids.add(m.id);
        this.query(
          'INSERT INTO messages(id,nick,text,tag,timestamp) VALUES(?,?,?,?,?)',
          m.id,
          ...args,
          m.timestamp,
        );
      }
      const saved = this.list().reverse();
      requireThat(
        saved.length === rows.length &&
          saved.every((m, i) => Object.keys(m).every((k) => m[k] === (rows[i][k] ?? ''))),
        '迁移逐字段校验失败',
        409,
      );
      this.query('UPDATE meta SET rev=1,imported=1 WHERE k=1');
      return { rev: 1, count: saved.length };
    });
  }
}
