/* PATCH  /api/orders/:id  —— 改状态（new / making / done）
   DELETE /api/orders/:id  —— 删除订单
   两者都需要看板密码 X-Board-Key
*/

const STATUSES = ['new', 'making', 'done'];
const KEEP_DAYS = 30;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });

const authed = (request, env) =>
  !!env.BOARD_KEY && (request.headers.get('X-Board-Key') || '') === env.BOARD_KEY;

export async function onRequestPatch({ request, env, params }) {
  if (!authed(request, env)) return json({ error: '密码不对' }, 401);
  if (!env.ORDERS) return json({ error: 'KV 未绑定（ORDERS）' }, 500);

  let b;
  try { b = await request.json(); } catch { return json({ error: '格式错误' }, 400); }
  if (!STATUSES.includes(b.status)) return json({ error: '未知状态' }, 400);

  const key = 'order:' + params.id;
  const order = await env.ORDERS.get(key, 'json');
  if (!order) return json({ error: '订单不存在' }, 404);

  order.status = b.status;
  order.updatedAt = Date.now();
  await env.ORDERS.put(key, JSON.stringify(order), {
    expirationTtl: 60 * 60 * 24 * KEEP_DAYS
  });

  return json({ ok: true, order });
}

export async function onRequestDelete({ request, env, params }) {
  if (!authed(request, env)) return json({ error: '密码不对' }, 401);
  if (!env.ORDERS) return json({ error: 'KV 未绑定（ORDERS）' }, 500);
  await env.ORDERS.delete('order:' + params.id);
  return json({ ok: true });
}
