// CACHE LAYER. Uses Redis when REDIS_URL is set, otherwise an in-memory Map with the same API.
// Strategy used: CACHE-ASIDE (read-through) + TTL + invalidate-on-write.
//   1) get(key) -> hit: return it            2) miss: run the real query, set(key, value, ttl)
//   3) when data changes (doctor edited, review added...) delByPrefix('doctors:') so nobody reads stale data
// NOT cached on purpose: slot availability and bookings - correctness matters more than speed there.
const env = require('./env');
const logger = require('./logger');

class MemoryStore {
  constructor() { this.map = new Map(); this.name = 'memory'; }
  async get(k) { const e = this.map.get(k); if (!e) return null; if (e.exp && e.exp < Date.now()) { this.map.delete(k); return null; } return e.value; }
  async set(k, v, ttl) { this.map.set(k, { value: v, exp: ttl ? Date.now() + ttl * 1000 : 0 }); }
  async del(k) { this.map.delete(k); }
  async delByPrefix(p) { let n = 0; for (const k of [...this.map.keys()]) if (k.startsWith(p)) { this.map.delete(k); n++; } return n; }
  async incr(k, ttl) {
    const now = Date.now(); const e = this.map.get(k);
    if (!e || (e.exp && e.exp < now)) { this.map.set(k, { value: 1, exp: now + ttl * 1000 }); return { count: 1, ttl }; }
    e.value += 1; return { count: e.value, ttl: Math.max(Math.ceil((e.exp - now) / 1000), 1) };
  }
  async size() { return this.map.size; }
  async close() {}
}

class RedisStore {
  constructor(url) {
    const Redis = require('ioredis');
    this.name = 'redis';
    this.client = new Redis(url, { maxRetriesPerRequest: 2, enableOfflineQueue: false, lazyConnect: false });
    this.client.on('error', (e) => logger.warn('redis_error', { message: e.message }));
    this.client.on('connect', () => logger.info('redis_connected'));
  }
  async get(k) { const v = await this.client.get(k); return v === null ? null : JSON.parse(v); }
  async set(k, v, ttl) { await (ttl ? this.client.set(k, JSON.stringify(v), 'EX', ttl) : this.client.set(k, JSON.stringify(v))); }
  async del(k) { await this.client.del(k); }
  async delByPrefix(p) {
    let n = 0;
    const stream = this.client.scanStream({ match: `${p}*`, count: 100 });
    for await (const keys of stream) if (keys.length) { await this.client.del(...keys); n += keys.length; }
    return n;
  }
  async incr(k, ttl) {
    const count = await this.client.incr(k);
    if (count === 1) await this.client.expire(k, ttl);
    return { count, ttl: Math.max(await this.client.ttl(k), 1) };
  }
  async size() { return this.client.dbsize(); }
  async close() { await this.client.quit(); }
}

const stats = { hits: 0, misses: 0, errors: 0 };
let store; let mode;

function init() {
  if (store) return store;
  if (env.NODE_ENV === 'test' && !process.env.CACHE_IN_TEST) { mode = 'disabled'; store = new MemoryStore(); return store; }
  if (env.REDIS_URL) {
    try { store = new RedisStore(env.REDIS_URL); mode = 'redis'; return store; }
    catch (e) { logger.warn('redis_unavailable_using_memory', { message: e.message }); }
  }
  store = new MemoryStore(); mode = 'memory';
  return store;
}

const enabled = () => { init(); return mode !== 'disabled'; };

// cache-aside helper:  const data = await cache.wrap('doctors:list:...', 60, () => expensiveQuery())
async function wrap(key, ttl, loader) {
  if (!enabled()) return loader();
  try {
    const hit = await store.get(key);
    if (hit !== null) { stats.hits += 1; return hit; }
  } catch (e) { stats.errors += 1; }
  stats.misses += 1;
  const fresh = await loader();
  try { await store.set(key, fresh, ttl ?? env.CACHE_TTL_SECONDS); } catch (e) { stats.errors += 1; }
  return fresh;
}

const safe = (fn) => async (...a) => { if (!enabled()) return undefined; try { return await fn(...a); } catch { stats.errors += 1; return undefined; } };
const del = safe((k) => store.del(k));
const delByPrefix = safe((p) => store.delByPrefix(p));

async function incr(key, ttl) {
  init();
  try { return await store.incr(key, ttl); } catch { stats.errors += 1; return { count: 0, ttl }; } // fail open: never block users because Redis is down
}

async function info() {
  init();
  let keys = 0; try { keys = await store.size(); } catch { /* ignore */ }
  const total = stats.hits + stats.misses;
  return { mode, keys, ...stats, hitRate: total ? Number((stats.hits / total).toFixed(2)) : 0 };
}

const close = async () => { if (store) await store.close(); store = undefined; };
const reset = () => { stats.hits = 0; stats.misses = 0; stats.errors = 0; };

module.exports = { init, wrap, del, delByPrefix, incr, info, close, enabled, reset, MemoryStore };
