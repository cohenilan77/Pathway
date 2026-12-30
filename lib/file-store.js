import fs from 'fs';
import path from 'path';

const DB_PATH = path.join(process.cwd(), '.data', 'devdb.json');

function load() {
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return { kv: {}, sets: {}, expires: {} };
  }
}

function save(db) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

let queue = Promise.resolve();
function serialize(fn) {
  const result = queue.then(fn);
  queue = result.then(() => {}, () => {});
  return result;
}

function isExpired(db, key) {
  const exp = db.expires[key];
  return exp && Date.now() > exp;
}

// Redis-style inclusive range: negative indexes count from the end, and
// out-of-range bounds are clamped. Returns [from, toExclusive] for slice().
function redisRange(length, start = 0, stop = -1) {
  let from = Number(start) || 0;
  let to = stop === undefined ? -1 : Number(stop);
  if (from < 0) from = Math.max(length + from, 0);
  if (to < 0) to = length + to;
  if (to >= length) to = length - 1;
  if (from > to) return [0, 0];
  return [from, to + 1];
}

// Redis KEYS glob: * matches any run, ? one char, [...] a character class.
function globToRegExp(pattern) {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '*') re += '.*';
    else if (ch === '?') re += '.';
    else if (ch === '[') {
      const close = pattern.indexOf(']', i + 1);
      if (close === -1) { re += '\\['; continue; }
      // [^x] negates in both Redis and JS regex, so the class passes through.
      const cls = pattern.slice(i + 1, close).replace(/\\/g, '\\\\');
      re += `[${cls}]`;
      i = close;
    } else if (ch === '\\' && i + 1 < pattern.length) {
      re += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    } else re += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export const fileStore = {
  async get(key) {
    return serialize(() => {
      const db = load();
      if (isExpired(db, key)) {
        delete db.kv[key];
        delete db.expires[key];
        save(db);
        return null;
      }
      return db.kv[key] ?? null;
    });
  },

  async set(key, value, opts) {
    return serialize(() => {
      const db = load();
      if (opts?.nx && db.kv[key] !== undefined && !isExpired(db, key)) return null;
      db.kv[key] = value;
      if (opts && opts.ex) {
        db.expires[key] = Date.now() + opts.ex * 1000;
      } else {
        delete db.expires[key];
      }
      save(db);
      return 'OK';
    });
  },

  // Counters, as in Redis: one atomic step that keeps any expiry.
  async incr(key, step = 1) {
    return serialize(() => {
      const db = load();
      if (isExpired(db, key)) {
        delete db.kv[key];
        delete db.expires[key];
      }
      db.kv[key] = (Number(db.kv[key]) || 0) + step;
      save(db);
      return db.kv[key];
    });
  },

  async decr(key) {
    return this.incr(key, -1);
  },

  async expire(key, seconds) {
    return serialize(() => {
      const db = load();
      db.expires[key] = Date.now() + seconds * 1000;
      save(db);
      return 1;
    });
  },

  async getdel(key) {
    return serialize(() => {
      const db = load();
      const value = isExpired(db, key) ? null : (db.kv[key] ?? null);
      delete db.kv[key];
      delete db.expires[key];
      save(db);
      return value;
    });
  },

  async del(key) {
    return serialize(() => {
      const db = load();
      delete db.kv[key];
      delete db.expires[key];
      delete db.sets[key];
      if (db.lists) delete db.lists[key];
      save(db);
      return 1;
    });
  },

  async rpush(key, value) {
    return serialize(() => {
      const db = load();
      if (!db.lists) db.lists = {};
      if (!db.lists[key]) db.lists[key] = [];
      db.lists[key].push(value);
      save(db);
      return db.lists[key].length;
    });
  },

  async lpush(key, value) {
    return serialize(() => {
      const db = load();
      if (!db.lists) db.lists = {};
      if (!db.lists[key]) db.lists[key] = [];
      db.lists[key].unshift(value);
      save(db);
      return db.lists[key].length;
    });
  },

  async lrange(key, start = 0, stop = -1) {
    return serialize(() => {
      const db = load();
      const list = (db.lists && db.lists[key]) || [];
      return list.slice(...redisRange(list.length, start, stop));
    });
  },

  async lindex(key, index) {
    return serialize(() => {
      const db = load();
      const list = (db.lists && db.lists[key]) || [];
      let i = Number(index) || 0;
      if (i < 0) i = list.length + i;
      return i >= 0 && i < list.length ? list[i] : null;
    });
  },

  async ltrim(key, start, stop) {
    return serialize(() => {
      const db = load();
      if (db.lists && db.lists[key]) {
        const list = db.lists[key];
        db.lists[key] = list.slice(...redisRange(list.length, start, stop));
        save(db);
      }
      return 'OK';
    });
  },

  async keys(pattern = '*') {
    return serialize(() => {
      const db = load();
      const re = globToRegExp(String(pattern));
      const live = Object.keys(db.kv || {}).filter((k) => !isExpired(db, k));
      const all = new Set([
        ...live,
        ...Object.keys(db.sets || {}).filter((k) => db.sets[k].length > 0),
        ...Object.keys(db.lists || {}).filter((k) => db.lists[k].length > 0),
      ]);
      return [...all].filter((k) => re.test(k));
    });
  },

  async sadd(key, member) {
    return serialize(() => {
      const db = load();
      if (!db.sets[key]) db.sets[key] = [];
      const added = db.sets[key].includes(member) ? 0 : 1;
      if (added) db.sets[key].push(member);
      save(db);
      return added;
    });
  },

  async smembers(key) {
    return serialize(() => {
      const db = load();
      return db.sets[key] || [];
    });
  },

  async srem(key, member) {
    return serialize(() => {
      const db = load();
      if (db.sets[key]) {
        db.sets[key] = db.sets[key].filter((m) => m !== member);
      }
      save(db);
      return 1;
    });
  },

  async scard(key) {
    return serialize(() => {
      const db = load();
      return (db.sets[key] || []).length;
    });
  },

  async sismember(key, member) {
    return serialize(() => {
      const db = load();
      return (db.sets[key] || []).includes(member) ? 1 : 0;
    });
  },
};
