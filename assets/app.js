/* =============================================================
   Dirty Soda Bar — 界面逻辑
   菜单内容全部来自 menus/*.json，这个文件只负责渲染和交互。
   ============================================================= */

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- 全局状态 ---------- */
let MENU = null;          // 当前菜单数据
let MENU_INDEX = null;    // 菜单清单
const state = { base: null, syrups: {}, fresh: [], top: null, sig: null };

const D = {
  bases:  () => MENU.bases,
  syrups: () => MENU.syrups,
  fresh:  () => MENU.fresh,
  tops:   () => MENU.tops,
  sigs:   () => MENU.signatures,
  rules:  () => Object.assign({ maxPumps: 3, maxFresh: 2, maxJuice: 2 }, MENU.rules || {})
};

const find     = (a, k) => a.find(x => x.k === k);
const isFree   = k => !!(find(D.syrups(), k) || {}).free;
const unitOf   = k => (find(D.syrups(), k) || {}).unit || '泵';
const pumpTotal = () => Object.keys(state.syrups).filter(k => !isFree(k))
                          .reduce((n, k) => n + state.syrups[k], 0);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* =============================================================
   启动
   ============================================================= */
boot();

async function boot() {
  try {
    MENU_INDEX = await getJSON('menus/index.json');
  } catch (e) {
    return fail('读不到 menus/index.json —— 请用本地服务器或部署后打开（不能直接双击 html）。');
  }
  const wanted = new URLSearchParams(location.search).get('menu')
    || localStorage.getItem('ds.menu')
    || MENU_INDEX.default
    || MENU_INDEX.menus[0].id;

  renderMenuTabs();
  await loadMenu(MENU_INDEX.menus.some(m => m.id === wanted) ? wanted : MENU_INDEX.menus[0].id);
  wireStaticUI();
}

function fail(msg) {
  document.body.innerHTML = `<div class="boot-err">${esc(msg)}</div>`;
}

async function getJSON(path) {
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error(path + ' → ' + r.status);
  return r.json();
}

/* ---------- 菜单切换 ---------- */
function renderMenuTabs() {
  const box = $('#menuSwitch');
  box.innerHTML = '';
  if (MENU_INDEX.menus.length < 2) { box.style.display = 'none'; return; }
  MENU_INDEX.menus.forEach(m => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'menu-tab';
    b.dataset.id = m.id;
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `${esc(m.name)}${m.nameEn ? `<small>${esc(m.nameEn)}</small>` : ''}`;
    b.onclick = () => loadMenu(m.id);
    box.appendChild(b);
  });
}

async function loadMenu(id) {
  const entry = MENU_INDEX.menus.find(m => m.id === id);
  if (!entry) return;
  try {
    MENU = await getJSON('menus/' + entry.file);
  } catch (e) {
    return toast('菜单加载失败：' + entry.file);
  }
  localStorage.setItem('ds.menu', id);
  const url = new URL(location.href);
  url.searchParams.set('menu', id);
  history.replaceState(null, '', url);

  $$('#menuSwitch .menu-tab').forEach(t =>
    t.setAttribute('aria-pressed', String(t.dataset.id === id)));

  // 换菜单 = 清空当前这一杯
  state.base = null; state.syrups = {}; state.fresh = []; state.top = null; state.sig = null;

  applyCopy();
  buildAll();
  render();
  runHeroDemo();
}

/* ---------- 文案 ---------- */
function applyCopy() {
  const h = MENU.hero || {};
  $('#heroTitle').innerHTML = `${esc(h.title || 'DIRTY')}<span>${esc(h.titleAccent || 'SODA')}</span>`;
  $('#heroNote').textContent = h.note || '';
  document.title = `${MENU.name || 'Dirty Soda'} · Dirty Soda Bar`;

  const sec = MENU.sections || {};
  const sg = sec.signatures || {}, bd = sec.builder || {};
  $('#sigTitle').textContent = sg.title || '招牌特调';
  $('#sigTag').textContent   = sg.tag   || 'SIGNATURE';
  $('#sigLede').textContent  = sg.lede  || '';
  $('#bldTitle').textContent = bd.title || '自己搭一杯';
  $('#bldTag').textContent   = bd.tag   || 'BUILD YOUR OWN';
  $('#bldLede').textContent  = bd.lede  || '';

  const st = MENU.steps || {};
  [['base', 1], ['syrup', 2], ['fresh', 3], ['top', 4]].forEach(([pre, n]) => {
    const key = pre === 'syrup' ? 'syrups' : pre;
    const s = st[key] || {};
    $('#' + pre + 'No').textContent = s.no ?? n;
    $('#' + pre + 'Title').innerHTML =
      `${esc(s.title || '')} <span class="chip-en">${esc(s.titleEn || '')}</span>`;
    $('#' + pre + 'Meta').textContent = s.meta || '';
  });
}
const metaOf = key => (MENU.steps || {})[key]?.meta || '';

/* =============================================================
   杯子绘制
   ============================================================= */
function mix(list) {
  if (!list.length) return null;
  const rgb = list.map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const a = rgb.reduce((p, c) => [p[0] + c[0], p[1] + c[1], p[2] + c[2]], [0, 0, 0]).map(v => Math.round(v / rgb.length));
  return `rgb(${a[0]},${a[1]},${a[2]})`;
}
function drawCup(stage) {
  const cup = $('.cup', stage), chunks = $('.chunks', stage);
  const syrupKeys = Object.keys(state.syrups).filter(k => state.syrups[k] > 0);
  const pumps = syrupKeys.reduce((n, k) => n + state.syrups[k], 0);
  const syrupH = pumps ? 6 + pumps * 3 : 0;
  const topH = state.top ? 22 : 0;
  const baseH = state.base ? Math.max(0, 88 - syrupH - topH) : 0;
  const layers = [];
  if (syrupH) layers.push({ h: syrupH, c: mix(syrupKeys.map(k => find(D.syrups(), k).c)) });
  if (baseH)  layers.push({ h: baseH,  c: find(D.bases(), state.base).c });
  if (topH)   layers.push({ h: topH,   c: find(D.tops(), state.top).c });
  $$('.layer', cup).forEach(n => n.remove());
  layers.forEach(l => {
    const d = document.createElement('div');
    d.className = 'layer'; d.style.height = l.h + '%'; d.style.background = l.c;
    cup.appendChild(d);
  });
  const spots = [[26, 46], [58, 58], [40, 68], [68, 40], [34, 58]];
  chunks.innerHTML = '';
  state.fresh.forEach((k, i) => {
    const f = find(D.fresh(), k); if (!f) return;
    const p = spots[i % spots.length], sz = stage.classList.contains('mini') ? 5 : 11;
    const d = document.createElement('div');
    d.className = 'chunk';
    d.style.cssText = `left:${p[0]}%;top:${p[1]}%;width:${sz}px;height:${sz}px;background:${f.c};`;
    chunks.appendChild(d);
  });
}
const paint = () => $$('#heroCup, #miniCup').forEach(drawCup);

/* =============================================================
   构建界面
   ============================================================= */
function chipEl(item, opts = {}) {
  const b = document.createElement('button');
  b.className = 'chip'; b.type = 'button'; b.dataset.k = item.k;
  b.setAttribute('aria-pressed', 'false');
  b.innerHTML = `<span class="dot" style="--c:${esc(item.c)}"></span>
    <span class="chip-txt"><span class="chip-zh">${esc(item.zh)}<span class="chip-en">${esc(item.en)}</span>${item.pill ? `<span class="pill">${esc(item.pill)}</span>` : ''}</span>
    <span class="chip-note">${esc(item.note || '')}</span></span>`;
  if (opts.pumps) {
    const p = document.createElement('span');
    p.className = 'pumps';
    p.innerHTML = `<button class="pump-btn" data-a="-" aria-label="减少${esc(item.zh)}">−</button>
      <span class="pump-n" data-n>0 ${esc(item.unit || '泵')}</span>
      <button class="pump-btn" data-a="+" aria-label="增加${esc(item.zh)}">+</button>`;
    b.appendChild(p);
  }
  return b;
}

function buildAll() {
  const R = D.rules();

  const bc = $('#baseChips'); bc.innerHTML = '';
  D.bases().forEach(x => {
    const c = chipEl(x);
    c.onclick = () => { state.base = state.base === x.k ? null : x.k; touch(); };
    bc.appendChild(c);
  });

  const sc = $('#syrupChips'); sc.innerHTML = '';
  D.syrups().forEach(x => {
    const c = chipEl(x, { pumps: true });
    c.onclick = e => {
      const btn = e.target.closest('.pump-btn');
      const dir = btn ? (btn.dataset.a === '+' ? 1 : -1) : 1;
      const cur = state.syrups[x.k] || 0;
      if (dir > 0) {
        if (x.free && cur >= R.maxJuice)      { toast(`${x.zh}最多 ${R.maxJuice} ${x.unit || '份'}`); return; }
        if (!x.free && pumpTotal() >= R.maxPumps) { toast(`糖浆最多 ${R.maxPumps} 泵，够甜啦`); return; }
      }
      state.syrups[x.k] = Math.max(0, cur + dir);
      touch();
    };
    sc.appendChild(c);
  });

  const fc = $('#freshChips'); fc.innerHTML = '';
  D.fresh().forEach(x => {
    const c = chipEl(x);
    c.onclick = () => {
      const i = state.fresh.indexOf(x.k);
      if (i > -1) state.fresh.splice(i, 1);
      else if (state.fresh.length >= R.maxFresh) { toast(`最多选 ${R.maxFresh} 种，先取消一个`); return; }
      else state.fresh.push(x.k);
      touch();
    };
    fc.appendChild(c);
  });

  const tc = $('#topChips'); tc.innerHTML = '';
  D.tops().forEach(x => {
    const c = chipEl(x);
    c.onclick = () => { state.top = state.top === x.k ? null : x.k; touch(); };
    tc.appendChild(c);
  });

  const sl = $('#sigList'); sl.innerHTML = '';
  D.sigs().forEach(s => {
    const b = document.createElement('button');
    b.className = 'sig'; b.type = 'button'; b.dataset.k = s.k;
    b.innerHTML = `<div class="cup-stage mini" aria-hidden="true"><div class="straw"></div><div class="rim"></div><div class="cup"><div class="chunks"></div></div></div>
      <div class="sig-body">
        <div class="sig-name">${esc(s.zh)}</div>
        <div class="sig-en">${esc(s.en)}</div>
        <div class="sig-ing">${recipeLine(s)}</div>
        <div class="sig-pick">点一下 → 就这杯</div>
      </div>`;
    b.onclick = () => {
      state.base = s.base; state.syrups = { ...s.syrups };
      state.fresh = [...(s.fresh || [])]; state.top = s.top; state.sig = s.k;
      touch(); toast(`已选：${s.zh}`);
      $$('.sig').forEach(x => { if (x !== b) clearSig(x); });
      drawSig(b, s);
      $('#builder').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    sl.appendChild(b);
  });
}

function clearSig(el) {
  $$('.layer', el).forEach(n => n.remove());
  $('.chunks', el).innerHTML = '';
}
function drawSig(el, s) {
  clearSig(el);
  const cup = $('.cup', el), chunks = $('.chunks', el);
  const sk = Object.keys(s.syrups || {});
  const pumps = sk.reduce((n, k) => n + s.syrups[k], 0);
  const sh = pumps ? 6 + pumps * 3 : 0, th = s.top ? 22 : 0, bh = 88 - sh - th;
  const L = [];
  if (sh) L.push({ h: sh, c: mix(sk.map(k => find(D.syrups(), k).c)) });
  L.push({ h: bh, c: find(D.bases(), s.base).c });
  if (th) L.push({ h: th, c: find(D.tops(), s.top).c });
  L.forEach(l => {
    const d = document.createElement('div');
    d.className = 'layer'; d.style.height = l.h + '%'; d.style.background = l.c;
    cup.appendChild(d);
  });
  const spots = [[26, 46], [58, 58], [40, 68]];
  (s.fresh || []).forEach((k, i) => {
    const f = find(D.fresh(), k); if (!f) return;
    const p = spots[i % 3];
    const d = document.createElement('div');
    d.className = 'chunk';
    d.style.cssText = `left:${p[0]}%;top:${p[1]}%;width:5px;height:5px;background:${f.c};`;
    chunks.appendChild(d);
  });
}

function recipeLine(s) {
  const zh = [], en = [];
  const b = find(D.bases(), s.base); if (b) { zh.push(b.zh); en.push(b.en); }
  Object.keys(s.syrups || {}).forEach(k => {
    const x = find(D.syrups(), k); if (!x) return;
    zh.push(`${x.zh}${x.free ? '' : '糖浆'} ${s.syrups[k]}${x.unit || '泵'}`);
    en.push(`${x.en}${x.free ? '' : ' Syrup'} ×${s.syrups[k]}`);
  });
  (s.fresh || []).forEach(k => { const f = find(D.fresh(), k); if (f) { zh.push(f.zh); en.push(f.en); } });
  if (s.top) { const t = find(D.tops(), s.top); if (t) { zh.push(`${t.zh}（顶层）`); en.push(`${t.en}, on top`); } }
  return `<span class="ing-zh">${esc(zh.join(' + '))}</span><span class="ing-en">${esc(en.join(' + '))}</span>`;
}

/* =============================================================
   同步渲染
   ============================================================= */
function touch() { state.sig = matchSig(); render(); }

function matchSig() {
  const key = o => JSON.stringify([
    o.base,
    Object.keys(o.syrups || {}).filter(k => o.syrups[k] > 0).sort().map(k => [k, o.syrups[k]]),
    [...(o.fresh || [])].sort(),
    o.top || null
  ]);
  const me = key(state);
  const hit = D.sigs().find(s => key({ base: s.base, syrups: s.syrups, fresh: s.fresh, top: s.top }) === me);
  return hit ? hit.k : null;
}

function render() {
  const R = D.rules();
  $$('#baseChips .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.k === state.base)));

  const total = pumpTotal();
  $$('#syrupChips .chip').forEach(c => {
    const k = c.dataset.k, n = state.syrups[k] || 0, free = isFree(k);
    c.setAttribute('aria-pressed', String(n > 0));
    $('[data-n]', c).textContent = n + ' ' + unitOf(k);
    $('[data-a="-"]', c).disabled = n === 0;
    $('[data-a="+"]', c).disabled = free ? (n >= R.maxJuice) : (total >= R.maxPumps);
  });

  const juiceKeys = D.syrups().filter(s => s.free).map(s => s.k);
  const juice = juiceKeys.reduce((n, k) => n + (state.syrups[k] || 0), 0);
  const bits = [];
  if (total) bits.push(`糖浆 ${total} 泵`);
  if (juice) bits.push(`果汁 ${juice} 份`);
  $('#syrupMeta').textContent = bits.length
    ? `已加 ${bits.join(' + ')}${(total && total < 2) ? '（建议 2–3 泵）' : ''}`
    : metaOf('syrups');

  $$('#freshChips .chip').forEach(c => {
    const on = state.fresh.includes(c.dataset.k);
    c.setAttribute('aria-pressed', String(on));
    c.dataset.mute = (!on && state.fresh.length >= R.maxFresh) ? '1' : '0';
  });
  const fm = $('#freshMeta');
  const freshFull = state.fresh.length >= R.maxFresh;
  fm.textContent = freshFull ? '已选满，取消一个再换' : metaOf('fresh');
  fm.className = 'step-meta' + (freshFull ? ' warn' : '');

  $$('#topChips .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.k === state.top)));
  $$('.sig').forEach(s => s.dataset.on = (s.dataset.k === state.sig) ? '1' : '0');

  const sig = state.sig ? find(D.sigs(), state.sig) : null;
  $('#barLabel').textContent = sig ? sig.zh : '你的这一杯';
  $('#barSum').textContent = summary() || '先从气泡底开始 →';
  $('#showTicket').disabled = !state.base;
  paint();
}

function summary() {
  const p = [];
  if (state.base) p.push(find(D.bases(), state.base).zh);
  Object.keys(state.syrups).filter(k => state.syrups[k] > 0)
    .forEach(k => p.push(find(D.syrups(), k).zh + state.syrups[k] + unitOf(k)));
  state.fresh.forEach(k => p.push(find(D.fresh(), k).zh));
  if (state.top) p.push(find(D.tops(), state.top).zh);
  return p.join(' · ');
}

/* =============================================================
   做法卡片
   ============================================================= */
function currentDrink() {
  const sig = state.sig ? find(D.sigs(), state.sig) : null;
  const nm = x => `${x.zh} (${x.en})`;
  const steps = ['杯子加满冰块'];
  const sk = Object.keys(state.syrups).filter(k => state.syrups[k] > 0 && !isFree(k));
  const jk = Object.keys(state.syrups).filter(k => state.syrups[k] > 0 && isFree(k));
  if (sk.length) steps.push('杯底先下糖浆：' + sk.map(k => nm(find(D.syrups(), k)) + ' ' + state.syrups[k] + ' 泵').join('、'));
  if (jk.length) steps.push('倒入 ' + jk.map(k => nm(find(D.syrups(), k)) + ' ' + state.syrups[k] + ' 份').join('、') + '（约 30ml 一份）');
  steps.push('倒入 ' + nm(find(D.bases(), state.base)) + ' 一罐，沿杯壁慢倒');
  if (state.fresh.length) steps.push('放入 ' + state.fresh.map(k => nm(find(D.fresh(), k))).join('、'));
  if (state.top) steps.push('最上层缓缓倒入 ' + nm(find(D.tops(), state.top)) + '，不要搅');
  else steps.push('不加奶盖，直接喝');

  return {
    menu: MENU.id,
    menuName: MENU.name,
    name: sig ? sig.zh : '自选特调',
    nameEn: sig ? sig.en : 'Custom Build',
    summary: summary(),
    steps
  };
}

function openTicket() {
  const d = currentDrink();
  $('#tName').textContent = d.name;
  $('#tEn').textContent = d.nameEn;
  const ol = $('#tSteps'); ol.innerHTML = '';
  d.steps.forEach(t => { const li = document.createElement('li'); li.textContent = t; ol.appendChild(li); });
  $('#ordState').textContent = ''; $('#ordState').className = 'order-state';
  $('#tOrder').disabled = false;
  $('#veil').dataset.open = '1';
  $('#tClose').focus();
}
const closeTicket = () => $('#veil').dataset.open = '0';

/* ---------- 分享 ---------- */
function shareText() {
  const d = currentDrink();
  const lines = [];
  lines.push(`🥤 ${d.name} / ${d.nameEn}`);
  lines.push('');
  lines.push('配方：' + d.summary);
  lines.push('');
  lines.push('做法：');
  d.steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  lines.push('');
  lines.push(`—— Dirty Soda Bar · ${d.menuName}`);
  lines.push(location.origin + location.pathname + '?menu=' + d.menu);
  return lines.join('\n');
}

async function doShare() {
  const d = currentDrink();
  const text = shareText();
  if (navigator.share) {
    try {
      await navigator.share({ title: `${d.name} · Dirty Soda`, text });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;   // 用户自己取消，不提示
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('配方已复制，去粘贴给朋友吧');
  } catch (e) {
    legacyCopy(text) ? toast('配方已复制') : toast('复制失败，长按选中文字试试');
  }
}
function legacyCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  return ok;
}

/* ---------- 下单 ---------- */
async function submitOrder() {
  const d = currentDrink();
  const who = $('#ordName').value.trim();
  const note = $('#ordNote').value.trim();
  if (!who) { setOrdState('先写个名字或桌号', 'err'); $('#ordName').focus(); return; }
  localStorage.setItem('ds.who', who);
  $('#tOrder').disabled = true;
  setOrdState('发送中…', '');
  try {
    const r = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ who, note, ...d })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
    setOrdState(`已送到吧台 · 单号 ${j.id}`, 'ok');
    toast('下单成功！');
  } catch (e) {
    $('#tOrder').disabled = false;
    setOrdState('下单失败：' + e.message + '（本地预览时没有后端是正常的）', 'err');
  }
}
function setOrdState(msg, cls) {
  const el = $('#ordState');
  el.textContent = msg;
  el.className = 'order-state' + (cls ? ' ' + cls : '');
}

/* ---------- toast ---------- */
let tt;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.dataset.on = '1';
  clearTimeout(tt); tt = setTimeout(() => el.dataset.on = '0', 1800);
}

/* =============================================================
   固定事件绑定
   ============================================================= */
function wireStaticUI() {
  $('#showTicket').onclick = openTicket;
  $('#tClose').onclick = closeTicket;
  $('#tShare').onclick = doShare;
  $('#tOrder').onclick = submitOrder;
  $('#veil').onclick = e => { if (e.target.id === 'veil') closeTicket(); };
  $('#tReset').onclick = () => {
    state.base = null; state.syrups = {}; state.fresh = []; state.top = null;
    $$('.sig').forEach(clearSig);
    touch(); closeTicket(); window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTicket(); });

  const who = localStorage.getItem('ds.who');
  if (who) $('#ordName').value = who;

  if (!navigator.share) $('#tShareLabel').textContent = '复制配方';
}

/* ---------- 首屏自己倒一杯的小动画 ---------- */
let demoTick;
function runHeroDemo() {
  clearInterval(demoTick);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const demo = D.sigs()[0]; if (!demo) return;
  const hero = $('#heroCup');
  let i = 0;
  const seq = [
    () => drawDemo(hero, { base: demo.base, syrups: {}, fresh: [], top: null }),
    () => drawDemo(hero, { base: demo.base, syrups: demo.syrups, fresh: [], top: null }),
    () => drawDemo(hero, { base: demo.base, syrups: demo.syrups, fresh: demo.fresh || [], top: null })
  ];
  demoTick = setInterval(() => {
    if (state.base) { clearInterval(demoTick); return; }
    seq[i](); if (++i >= seq.length) clearInterval(demoTick);
  }, 520);
}
function drawDemo(stage, s) {
  const save = { ...state };
  Object.assign(state, s); drawCup(stage); Object.assign(state, save);
}
