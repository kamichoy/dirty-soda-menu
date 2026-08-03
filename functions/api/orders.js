/* POST /api/orders   —— 顾客下单（公开）
   GET  /api/orders   —— 看板拉取订单（需要密码）

   依赖：
   · KV 绑定  ORDERS
   · 环境变量 BOARD_KEY（看板密码，设为 Secret）
*/

const KEEP_DAYS = 30;
const MAX_BODY = 8 * 1024;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });

export function authed(request, env) {
  const key = request.headers.get('X-Board-Key') || '';
  return !!env.BOARD_KEY && key === env.BOARD_KEY;
}

const clip = (v, n) => String(v ?? '').slice(0, n);

export async function onRequestPost({ request, env }) {
  if (!env.ORDERS) return json({ error: 'KV 未绑定（ORDERS）' }, 500);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ error: '内容过长' }, 413);

  let b;
  try { b = JSON.parse(raw); } catch { return json({ error: '格式错误' }, 400); }

  const who = clip(b.who, 24).trim();
  if (!who) return json({ error: '缺少名字' }, 400);
  if (!Array.isArray(b.steps) || !b.steps.length) return json({ error: '缺少做法' }, 400);

  const id = Math.random().toString(36).slice(2, 6) + Date.now().toString(36).slice(-3);
  const order = {
    id,
    ts: Date.now(),
    status: 'new',
    who,
    note: clip(b.note, 120).trim(),
    name: clip(b.name, 40),
    nameEn: clip(b.nameEn, 60),
    menu: clip(b.menu, 30),
    menuName: clip(b.menuName, 30),
    summary: clip(b.summary, 240),
    steps: b.steps.slice(0, 12).map(s => clip(s, 160))
  };

  await env.ORDERS.put('order:' + id, JSON.stringify(order), {
    expirationTtl: 60 * 60 * 24 * KEEP_DAYS
  });

  return json({ ok: true, id });
}

export async function onRequestGet({ request, env }) {
  if (!authed(request, env)) return json({ error: '密码不对' }, 401);
  if (!env.ORDERS) return json({ error: 'KV 未绑定（ORDERS）' }, 500);

  const orders = [];
  let cursor;
  do {
    const page = await env.ORDERS.list({ prefix: 'order:', cursor });
    const batch = await Promise.all(page.keys.map(k => env.ORDERS.get(k.name, 'json')));
    batch.forEach(o => o && orders.push(o));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);

  orders.sort((a, b) => b.ts - a.ts);
  return json({ orders });
}
