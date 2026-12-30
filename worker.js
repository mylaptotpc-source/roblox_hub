const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://mylaptotpc-source.github.io',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

function json(data, status = 200) {
  return Response.json(data, { status, headers: { ...corsHeaders, 'Cache-Control': 'no-store' } });
}
let schemaPromise;
async function ensureSchema(db) {
  if (!schemaPromise) schemaPromise = db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      token TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY(user_id) REFERENCES users(id)
    )`),
  ]).catch((e) => { schemaPromise = null; throw e; });
  await schemaPromise;
}
function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function passwordHash(password, saltHex) {
  const salt = saltHex ? Uint8Array.from(saltHex.match(/.{2}/g).map(x => parseInt(x, 16))) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
  const hash = [...new Uint8Array(bits)].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${[...salt].map(x => x.toString(16).padStart(2, '0')).join('')}$${hash}`;
}
async function authUser(request, db) {
  const match = (request.headers.get('Authorization') || '').match(/^Bearer\s+([a-f0-9]{64})$/i);
  if (!match) return null;
  return db.prepare('SELECT id, username, token FROM users WHERE token = ?').bind(match[1]).first();
}
export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return json({ message: 'Blox Fruits API is running.' });
    if (!env.BF_DB) return json({ error: 'D1 binding BF_DB is missing.' }, 500);
    try { await ensureSchema(env.BF_DB); } catch { return json({ error: 'Database initialization failed.' }, 500); }
    const db = env.BF_DB;
    const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};

    if (url.pathname === '/api/auth/register' && request.method === 'POST') {
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return json({ message: 'نام کاربری باید ۳ تا ۲۰ حرف انگلیسی، عدد یا _ باشد.' }, 400);
      if (password.length < 8 || password.length > 72) return json({ message: 'رمز عبور باید بین ۸ تا ۷۲ کاراکتر باشد.' }, 400);
      const token = randomToken();
      const hashed = await passwordHash(password);
      try {
        const result = await db.prepare('INSERT INTO users (username, password_hash, token) VALUES (?, ?, ?)').bind(username, hashed, token).run();
        return json({ token, profile: { id: result.meta.last_row_id, username } }, 201);
      } catch (e) {
        if (String(e.message).toLowerCase().includes('unique')) return json({ message: 'این نام کاربری قبلاً ثبت شده است.' }, 409);
        throw e;
      }
    }
    if (url.pathname === '/api/auth/login' && request.method === 'POST') {
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const user = await db.prepare('SELECT id, username, password_hash FROM users WHERE username = ? COLLATE NOCASE').bind(username).first();
      if (!user) return json({ message: 'نام کاربری یا رمز عبور اشتباه است.' }, 401);
      const [salt] = user.password_hash.split('$');
      if (await passwordHash(password, salt) !== user.password_hash) return json({ message: 'نام کاربری یا رمز عبور اشتباه است.' }, 401);
      const token = randomToken();
      await db.prepare('UPDATE users SET token = ? WHERE id = ?').bind(token, user.id).run();
      return json({ token, profile: { id: user.id, username: user.username } });
    }
    if (url.pathname === '/api/auth/me' && request.method === 'GET') {
      const user = await authUser(request, db);
      if (!user) return json({ message: 'ابتدا وارد حساب شو.' }, 401);
      return json({ profile: { id: user.id, username: user.username } });
    }
    if (url.pathname === '/api/reviews' && request.method === 'GET') {
      const rows = await db.prepare(`SELECT u.username AS name, r.text, r.rating, r.created_at AS date
        FROM reviews r JOIN users u ON u.id = r.user_id ORDER BY r.id DESC LIMIT 100`).all();
      return json({ reviews: rows.results || [] });
    }
    if (url.pathname === '/api/reviews/stats' && request.method === 'GET') {
      const row = await db.prepare('SELECT ROUND(AVG(rating), 1) AS avg, COUNT(*) AS count FROM reviews').first();
      return json({ avg: Number(row?.avg || 0), count: Number(row?.count || 0) });
    }
    if (url.pathname === '/api/reviews' && request.method === 'POST') {
      const user = await authUser(request, db);
      if (!user) return json({ message: 'برای ثبت نظر ابتدا وارد حساب Blox Fruits شو.' }, 401);
      const text = String(body.text || '').trim();
      const rating = Number(body.rating);
      if (!text || text.length > 500) return json({ message: 'متن نظر باید بین ۱ تا ۵۰۰ نویسه باشد.' }, 400);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return json({ message: 'امتیاز باید بین ۱ تا ۵ باشد.' }, 400);
      await db.prepare('INSERT INTO reviews (user_id, text, rating) VALUES (?, ?, ?)').bind(user.id, text, rating).run();
      return json({ ok: true }, 201);
    }
    return json({ error: 'Not found' }, 404);
  },
};
