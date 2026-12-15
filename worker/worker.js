/**
 * AffiliateSum YouTube bridge (Cloudflare Worker)
 *
 * Keeps the Google OAuth secrets and the channel's refresh token on the server,
 * and gives the dashboard read-only YouTube numbers. Nothing secret lives in the page or repo.
 *
 * Required settings (Cloudflare dashboard > Worker > Settings > Variables and Secrets):
 *   GOOGLE_CLIENT_ID      (secret)  OAuth client ID from Google Cloud
 *   GOOGLE_CLIENT_SECRET  (secret)  OAuth client secret
 *   DASH_KEY              (secret)  any long password; the dashboard sends it to read data
 *   ALLOWED_ORIGINS       (text, optional) comma list of page origins allowed to read, e.g.
 *                                   https://modd2020.github.io  (empty = any origin, key still required)
 * KV namespace binding named  YT  (stores the refresh token and a short cache).
 *
 * Routes:
 *   GET /                      status page
 *   GET /auth/start?key=...    sign in with the Google account that owns the channel
 *   GET /auth/callback         Google returns here (add this exact URL in Google Cloud)
 *   GET /api/youtube?days=28   JSON for the dashboard (header X-Dash-Key or ?key=)
 */

const SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
  'https://www.googleapis.com/auth/yt-analytics-monetary.readonly',
].join(' ');
const CACHE_SECONDS = 60 * 60; // YouTube Analytics updates about once a day; one hour keeps quota tiny

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (!env.YT) return text('ยังไม่ได้ผูก KV ชื่อ YT กับ Worker นี้', 500);
      for (const k of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'DASH_KEY'])
        if (!env[k]) return text('ยังไม่ได้ตั้งค่า ' + k, 500);

      if (url.pathname === '/') return html(await statusPage(env));
      if (url.pathname === '/auth/start') return authStart(url, env);
      if (url.pathname === '/auth/callback') return authCallback(url, env);
      if (url.pathname === '/api/youtube') {
        if (!keyOk(req, url, env)) return json({ error: 'bad_key' }, 401, cors);
        const days = clamp(parseInt(url.searchParams.get('days') || '28', 10) || 28, 7, 90);
        const fresh = url.searchParams.get('fresh') === '1';
        return json(await youtubeData(env, days, fresh), 200, cors);
      }
      return text('not found', 404);
    } catch (e) {
      const code = e.code || 'error';
      return json({ error: code, message: String(e.message || e) }, code === 'not_connected' || code === 'reconnect' ? 409 : 502, cors);
    }
  },
};

/* ---------- OAuth ---------- */
function redirectUri(url) { return url.origin + '/auth/callback'; }

async function authStart(url, env) {
  if (url.searchParams.get('key') !== env.DASH_KEY) return text('รหัส key ไม่ถูกต้อง', 401);
  const state = crypto.randomUUID();
  await env.YT.put('state:' + state, '1', { expirationTtl: 600 });
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(url),
    response_type: 'code',
    scope: SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return Response.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + q, 302);
}

async function authCallback(url, env) {
  const state = url.searchParams.get('state') || '';
  if (!state || !(await env.YT.get('state:' + state))) return text('ลิงก์หมดอายุ ลองกดเชื่อมต่อใหม่อีกครั้ง', 400);
  await env.YT.delete('state:' + state);
  if (url.searchParams.get('error')) return text('ยกเลิกการเชื่อมต่อ: ' + url.searchParams.get('error'), 400);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: url.searchParams.get('code') || '',
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri(url),
      grant_type: 'authorization_code',
    }),
  });
  const t = await r.json();
  if (!r.ok || !t.refresh_token) return text('เชื่อมต่อไม่สำเร็จ: ' + (t.error_description || t.error || 'ไม่ได้ refresh token'), 400);
  await env.YT.put('refresh_token', t.refresh_token);
  await env.YT.put('access_token', t.access_token, { expirationTtl: Math.max(60, (t.expires_in || 3600) - 120) });
  await env.YT.put('connected_at', new Date().toISOString());
  await env.YT.delete('cache:28');
  return html(`<h1>เชื่อมต่อ YouTube สำเร็จ</h1><p>ปิดหน้านี้แล้วกลับไปที่แดชบอร์ด กด "รีเฟรช" ในการ์ด YouTube ได้เลย</p>`);
}

async function accessToken(env) {
  const cached = await env.YT.get('access_token');
  if (cached) return cached;
  const refresh = await env.YT.get('refresh_token');
  if (!refresh) throw Object.assign(new Error('ยังไม่ได้เชื่อมต่อช่อง YouTube'), { code: 'not_connected' });
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: refresh,
      grant_type: 'refresh_token',
    }),
  });
  const t = await r.json();
  if (!r.ok) {
    if (t.error === 'invalid_grant') {
      await env.YT.delete('refresh_token');
      throw Object.assign(new Error('สิทธิ์หมดอายุหรือถูกยกเลิก ต้องเชื่อมต่อใหม่'), { code: 'reconnect' });
    }
    throw new Error('ขอ token ไม่สำเร็จ: ' + (t.error_description || t.error));
  }
  await env.YT.put('access_token', t.access_token, { expirationTtl: Math.max(60, (t.expires_in || 3600) - 120) });
  return t.access_token;
}

/* ---------- YouTube data ---------- */
async function youtubeData(env, days, fresh) {
  const ck = 'cache:' + days;
  if (!fresh) {
    const c = await env.YT.get(ck, 'json');
    if (c) return { ...c, cached: true };
  }
  const token = await accessToken(env);
  const get = async (u) => {
    const r = await fetch(u, { headers: { authorization: 'Bearer ' + token } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error?.message || 'HTTP ' + r.status), { status: r.status });
    return j;
  };

  const ch = await get('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true');
  const c = ch.items?.[0];
  if (!c) throw new Error('บัญชีนี้ยังไม่มีช่อง YouTube');

  const end = ymd(new Date());
  const start = ymd(new Date(Date.now() - (days - 1) * 864e5));
  const base = 'https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&startDate=' + start + '&endDate=' + end;

  const daily = await get(base + '&metrics=views,estimatedMinutesWatched,subscribersGained,subscribersLost&dimensions=day&sort=day');
  const rows = (daily.rows || []).map(([day, views, minutes, gained, lost]) => ({ day, views, minutes, subs: gained - lost }));

  // Revenue only works once the channel is in the YouTube Partner Program
  let revenue = null, revenueNote = '';
  try {
    const rev = await get(base + '&metrics=estimatedRevenue&dimensions=day&sort=day&currency=THB');
    const byDay = Object.fromEntries((rev.rows || []).map(([d, v]) => [d, v]));
    rows.forEach((r) => (r.revenue = byDay[r.day] ?? 0));
    revenue = (rev.rows || []).reduce((t, [, v]) => t + v, 0);
  } catch (e) {
    revenueNote = e.status === 403 ? 'ช่องยังไม่เข้าร่วมโปรแกรมพาร์ทเนอร์ (YPP) จึงยังไม่มีข้อมูลรายได้' : 'ดึงรายได้ไม่สำเร็จ: ' + e.message;
  }

  let top = [];
  try {
    const t = await get(base + '&metrics=views,estimatedMinutesWatched&dimensions=video&sort=-views&maxResults=5');
    const ids = (t.rows || []).map((r) => r[0]);
    if (ids.length) {
      const v = await get('https://www.googleapis.com/youtube/v3/videos?part=snippet&id=' + ids.join(','));
      const title = Object.fromEntries((v.items || []).map((i) => [i.id, i.snippet.title]));
      top = t.rows.map(([id, views, minutes]) => ({ id, title: title[id] || id, views, minutes }));
    }
  } catch (e) { /* top videos are optional */ }

  const out = {
    channel: {
      id: c.id,
      title: c.snippet.title,
      thumbnail: c.snippet.thumbnails?.default?.url || '',
      subscribers: c.statistics.hiddenSubscriberCount ? null : +c.statistics.subscriberCount,
      views: +c.statistics.viewCount,
      videos: +c.statistics.videoCount,
    },
    range: { start, end, days },
    daily: rows,
    totals: {
      views: rows.reduce((t, r) => t + r.views, 0),
      minutes: rows.reduce((t, r) => t + r.minutes, 0),
      subs: rows.reduce((t, r) => t + r.subs, 0),
      revenue,
    },
    revenueNote,
    top,
    fetchedAt: new Date().toISOString(),
  };
  await env.YT.put(ck, JSON.stringify(out), { expirationTtl: CACHE_SECONDS });
  return out;
}

/* ---------- helpers ---------- */
function keyOk(req, url, env) {
  const k = req.headers.get('x-dash-key') || url.searchParams.get('key') || '';
  if (k.length !== env.DASH_KEY.length) return false;
  let d = 0; for (let i = 0; i < k.length; i++) d |= k.charCodeAt(i) ^ env.DASH_KEY.charCodeAt(i);
  return d === 0;
}
function corsHeaders(req, env) {
  const origin = req.headers.get('origin') || '';
  const list = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const allow = !list.length ? '*' : list.includes(origin) ? origin : list[0];
  return { 'access-control-allow-origin': allow, 'access-control-allow-headers': 'x-dash-key', 'access-control-allow-methods': 'GET, OPTIONS', vary: 'origin' };
}
async function statusPage(env) {
  const at = await env.YT.get('connected_at');
  const ok = !!(await env.YT.get('refresh_token'));
  return `<h1>AffiliateSum YouTube bridge</h1><p>${ok ? 'เชื่อมต่อช่องแล้ว (ตั้งแต่ ' + at + ')' : 'ยังไม่ได้เชื่อมต่อช่อง YouTube'}</p><p>เชื่อมต่อจากปุ่มในแดชบอร์ด หรือเปิด <code>/auth/start?key=รหัสของคุณ</code></p>`;
}
const ymd = (d) => d.toISOString().slice(0, 10);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const text = (t, s = 200) => new Response(t, { status: s, headers: { 'content-type': 'text/plain; charset=utf-8' } });
const html = (b) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font:16px/1.6 system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px">${b}</body>`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
