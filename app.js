import * as C from './core.js';
import * as K from './look.js';
const { money, live } = C;

// ---------- small helpers ----------
const $ = s => document.querySelector(s);
function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (k in e && !k.includes('-') && typeof v !== 'string') e[k] = v; else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e;
}
const btn = (text, on, cls = '', p = {}) => h('button.btn' + cls, { type: 'button', onclick: on, ...p }, text);
const ext = (url, text) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => C.iso(new Date()), now = () => Date.now();
const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (ym, short) => (short ? MN[+ym.slice(5, 7) - 1].slice(0, 3) : MN[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4));
function dayName(d) { const g = C.dayGap(d, today()); if (!g) return 'Today'; if (g === 1) return 'Yesterday'; return new Date(d + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) }); }

// On a borrowed computer everything stays in sessionStorage, which is emptied when the tab closes.
let disk = localStorage; try { if (sessionStorage.getItem('ledger.brief')) disk = sessionStorage; } catch {}
const LS = { get(k) { try { return JSON.parse(disk.getItem('ledger.' + k)); } catch { return null; } }, set(k, v) { try { disk.setItem('ledger.' + k, JSON.stringify(v)); return true; } catch { toast('This device is out of storage space, so the last change may not be kept.'); return false; } }, del(k) { try { disk.removeItem('ledger.' + k); } catch {} } };

// ---------- data ----------
let R = LS.get('data') || {}, cfg = LS.get('cfg'), navs = LS.get('navs') || {};
let view = 'home', month = null, pick = { acc: '', cat: '', day: '', q: '' }, shown = 40;
const accs = () => live(R, 'acc').filter(a => !a.hid).sort((a, b) => (a.o || 0) - (b.o || 0));
const txs = () => live(R, 'tx');
const isCash = a => a.kind !== 'inv' && a.kind !== 'owe';
const accName = id => R[id]?.name || 'Unknown account';
const usual = () => { const l = accs().filter(isCash); return l.find(a => a.id === R.pref?.acc)?.id || l[0]?.id; };
const cats = type => [...(type === 'in' ? C.EARN : C.SPEND), ...(R.pref?.[type === 'in' ? 'earn' : 'spend'] || [])];
function commit(ch, quiet) { const t = now(); for (const [id, x] of Object.entries(ch)) R[id] = { ...x, m: t }; LS.set('data', R); schedule(); if (!quiet) render(); }
const before = ids => Object.fromEntries(ids.map(id => [id, R[id] ? { ...R[id] } : { k: 'tx', x: 1 }]));
const pref = p => commit({ pref: { ...(R.pref || { k: 'pref' }), ...p } }, true);
const MANY = /mutual fund|iccl|clearing corp|bse star/i; // one name, many different funds
function learn(x, dir) { // remember the choice for this name, so the next one files itself
  const names = [...new Set([x.p, x.n].filter(n => C.key(n)))], out = {};
  if ((x.p && MANY.test(x.p)) || (x.type === 'move' && [R[x.to], R[x.from]].some(a => a?.kind === 'owe'))) return out;
  if (x.type === 'move' && dir === 'in') { for (const n of names) out[C.ruleId(n, 'in')] = { k: 'rule', to: x.from }; return out; }
  for (const n of names) out[C.ruleId(n, x.type === 'move' ? 'out' : x.type)] = x.type === 'move' ? { k: 'rule', to: x.to } : { k: 'rule', cat: x.cat, ...(n === x.p && x.n && x.n !== x.p ? { name: x.n } : {}) };
  return out;
}

// ---------- adding ----------
function add(list) {
  const ch = {}; list.forEach(p => { const id = uid(), { id: _, ...x } = p; ch[id] = { ...x, k: 'tx', c: now() }; });
  const old = before(Object.keys(ch)); commit(ch); toast(`Added ${money(list[0].a)}${list[0].n ? ' ' + list[0].n : ''}`, 'Undo', () => commit(old));
}
function frequent() { // what you usually pay for, nearest to this time of day first
  const hr = new Date().getHours(), from = C.addDays(today(), -60), m = {};
  for (const x of txs()) if (x.type === 'out' && !x.gap && !x.rec && x.n && x.d > from) { const k = C.key(x.n) + x.a, q = m[k] ||= { type: 'out', n: x.n, a: x.a, cat: x.cat, from: x.from, w: 0, c: 0 }; q.c++; q.w += timed(x) && Math.abs(new Date(x.c).getHours() - hr) < 3 ? 3 : 1; }
  return Object.values(m).filter(q => q.c > 1).sort((a, b) => b.w - a.w).slice(0, 3).map(({ w, c, ...q }) => q);
}

// ---------- shared pieces ----------
const ICON = { 'Food & drinks': 'M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1-3 4-3 7h3v11', Snacks: 'M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 5h-2M8 3v2M12 3v2', Weekend: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4', Groceries: 'M4 9h16l-1.5 10h-13zM8 9l3-5M16 9l-3-5', Transport: 'M5 5h14v11H5zM5 11h14M8 16v3M16 16v3', 'Bills & utilities': 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', Shopping: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2', Health: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z', Fun: 'M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 7v10', Travel: 'M4 8h16v11H4zM9 8V5h6v3M9 8v11M15 8v11', 'Family and gifts': 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.500-7 10-7 10z', Education: 'M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9', 'Fees and charges': 'M6 18 18 6M9 7.500a1.500 1.500 0 1 1-3 0 1.500 1.500 0 0 1 3 0M18 16.500a1.500 1.500 0 1 1-3 0 1.500 1.500 0 0 1 3 0',
  other: 'M6 12h.01M12 12h.01M18 12h.01', in: 'M12 5v14M6 13l6 6 6-6', move: 'M4 8h15l-3-3M20 16H5l3 3', inv: 'M4 18l5-6 4 3 7-9M15 6h5v5', gold: 'M7 6h10l3 12H4zM9.500 6 8 18M14.500 6 16 18', person: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 20c1-4 4-6 8-6s7 2 8 6',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', pie: 'M12 3a9 9 0 1 0 9 9h-9zM16 3.500a9 9 0 0 1 4.500 4.500H16z', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', book: 'M5 4h14v16H5zM9 4v16M12.500 9H16', eye: 'M2 12s4-6.500 10-6.500S22 12 22 12s-4 6.500-10 6.500S2 12 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0', menu: 'M4 7h16M4 12h16M4 17h16', prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', file: 'M6 3h8l4 4v14H6zM14 3v4h4M12 11v6M9 14h6', look: 'M12 3a9 9 0 1 0 0 18c1.500 0 2-1 2-2 0-1.500 1-2 2-2h2a3 3 0 0 0 3-3c0-6-4-11-9-11zM8 10h.01M12 7h.01M16 10h.01', target: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0', bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', loop: 'M5 11a7 7 0 0 1 12-4l2 2M19 13a7 7 0 0 1-12 4l-2-2M19 5v4h-4M5 19v-4h4', cloud: 'M7 18a4 4 0 0 1-.500-8A6 6 0 0 1 18 11a3.500 3.500 0 0 1 0 7z', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', bank: 'M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16' };
function icon(k) { const S = 'http://www.w3.org/2000/svg', e = document.createElementNS(S, 'svg'), p = document.createElementNS(S, 'path'); for (const [a, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) e.setAttribute(a, v); p.setAttribute('d', ICON[k] || ICON.other); if (!ICON[k] || k === 'other') p.setAttribute('stroke-width', 3); e.append(p); return e; }
const nightNow = matchMedia('(prefers-color-scheme:dark)'), noCss = new URLSearchParams(location.search).has('plain'); // ?plain opens Bahi without your own CSS
let L = K.resolve(R.look, nightNow.matches);
function applyLook(saved = R.look) {
  L = K.resolve(saved, nightNow.matches); const e = document.documentElement, v = K.vars(L); for (const k in v) e.style.setProperty(k, v[k]);
  e.style.fontSize = L.size + '%'; Object.assign(e.dataset, { top: L.top, shape: L.shape, layout: L.layout, nav: L.nav, add: L.add, head: L.head }); $('meta[name=theme-color]').content = v['--hero']; for (const [q, u] of [['link[rel=manifest]', `manifest${L.icon === 'ba' ? '' : '-' + L.icon}.webmanifest`], ['link[rel=icon]', `icons/${L.icon}-192.png`], ['link[rel=apple-touch-icon]', `icons/${L.icon}-192.png`]]) if ($(q).getAttribute('href') !== u) $(q).setAttribute('href', u); ($('#mycss') || document.head.appendChild(h('style', { id: 'mycss' }))).textContent = noCss ? '' : String(L.css || '');
}
const setLook = p => { commit({ look: { k: 'look', ...(R.look || {}), ...p } }); };
const hue = c => K.catColor(L, c), mark = (c, k) => L.marks === 'dots' ? h('i.dot', { style: '--c:' + c }) : h('i.ico', { style: '--c:' + c }, icon(k)), dot = c => h('i.dot', { style: '--c:' + c }), catMark = c => mark(hue(c), ICON[c] && !/^(other|in|move)$/.test(c) ? c : 'other');
const round = p => L.cents ? money(p) : money(Math.round(p / 100) * 100);
const timed = x => x.c && C.iso(new Date(x.c)) === x.d && !((x.b || []).length && !(x.b || []).some(b => b[0] === 'g'));
const isSpend = c => cats('out').includes(c);
// Money a friend pays back is filed under the category it was for, and takes that much off its spending.
const cost = x => x.type === 'out' ? x.a : x.type === 'in' && isSpend(x.cat) ? -x.a : 0;
const sum = l => l.reduce((t, x) => t + x.a, 0), spent = l => l.reduce((t, x) => t + cost(x), 0);
function byCat(l) { const m = {}; for (const x of l) if (cost(x)) m[x.cat] = (m[x.cat] || 0) + cost(x); return Object.entries(m).sort((a, b) => b[1] - a[1]); }
const qty = (a, q) => a?.wt ? `${+q.toFixed(3)} g` : `${+q.toFixed(3)} units`;
function txRow(x) {
  const move = x.type === 'move', where = move ? `${accName(x.from)} to ${accName(x.to)}${x.q ? ', ' + qty(R[R[x.to]?.kind === 'inv' ? x.to : x.from], x.q) : ''}` : `${x.cat}, ${accName(x.type === 'in' ? x.to : x.from)}`, t = timed(x) ? new Date(x.c).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) + ', ' : '';
  return h('li', {}, h('button.row', { type: 'button', onclick: () => edit(x.id) }, move ? mark('var(--inv)', [R[x.to], R[x.from]].some(a => a?.kind === 'owe') ? 'person' : R[x.to]?.kind === 'inv' ? 'inv' : 'move') : x.type === 'in' ? mark('var(--in)', 'in') : catMark(x.cat), h('div.g', {}, h('b', {}, x.n || (move ? 'Moved' : x.cat)), h('span', {}, t + where)), h('div.amt.' + (move ? 'soft' : x.type), {}, (x.type === 'in' ? '+' : move ? '' : '−') + money(x.a))));
}
const prices = () => Object.fromEntries(accs().filter(a => a.code).map(a => [a.id, navs[a.code]?.list]));
function worth(a, l, P) { return a.kind === 'inv' ? C.holding(R, a, l, P[a.id]).value : C.balance(R, a, l); }
function ring(parts, on) {
  const S = 'http://www.w3.org/2000/svg', svg = document.createElementNS(S, 'svg'), tot = parts.reduce((t, p) => t + p.v, 0) || 1; svg.setAttribute('viewBox', '-50 -50 100 100'); svg.setAttribute('class', 'arc'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', parts.map(p => `${p.t} ${money(p.v)}`).join(', ')); let a = -Math.PI / 2;
  for (const p of parts) { const w = p.v / tot * 2 * Math.PI, gap = parts.length > 1 ? Math.min(.035, w / 3) : 0, b = a + Math.min(w, 6.2831) - gap, big = b - a > Math.PI ? 1 : 0, P = (r, q) => `${(r * Math.cos(q)).toFixed(3)} ${(r * Math.sin(q)).toFixed(3)}`, e = document.createElementNS(S, 'path'), ti = document.createElementNS(S, 'title');
    e.setAttribute('d', `M${P(48, a)}A48 48 0 ${big} 1 ${P(48, b)}L${P(37, b)}A37 37 0 ${big} 0 ${P(37, a)}Z`); e.style.fill = p.c; if (p.dim) e.setAttribute('class', 'dim'); ti.textContent = `${p.t} ${money(p.v)}`; e.append(ti); if (on) e.addEventListener('click', () => on(p)); svg.append(e); a += w; }
  return svg;
}

// ---------- pages ----------
const top = side => h('div.top', {}, h('h1', {}, side), h('button', { type: 'button', id: 'sync', onclick: syncDialog }, SYNC[sync.state]), h('button', { type: 'button', 'aria-label': shy ? 'Show amounts' : 'Hide amounts', 'aria-pressed': String(shy), onclick: () => { shy = !shy; LS.set('shy', shy); render(); } }, icon('eye')), h('button.menu', { type: 'button', 'aria-label': 'Menu', onclick: menu }, icon('menu')));
let shy = !!LS.get('shy');
const owed = l => accs().filter(a => a.kind === 'owe').map(a => [a, C.balance(R, a, l)]);
function nudge() { // one quiet line at most, for the most useful next step
  const ym = today().slice(0, 7), ended = C.addDays(ym + '-01', -1), gd = R.pref?.gd, n = txs().filter(x => x.s).length, banks = accs().filter(a => a.kind === 'bank'), old = banks.filter(a => !a.sd || C.dayGap(a.sd, today()) >= 35), l = (t, b, on) => h('button.nudge', { type: 'button', onclick: on }, h('span', {}, t), h('b', {}, b));
  if (n) return l(`${plural(n, 'payment')} to sort`, 'Sort', () => sortView());
  if (banks.length && (!gd || gd < ended)) return l(gd ? `${monthName(C.addDays(gd, 1).slice(0, 7))} is ready to add` : 'Fill in your payments from Google Pay', 'Add', () => importView());
  if (old.length && old.length < banks.length + 1 && gd) return l(`${old[0].name} statement not added ${old[0].sd ? 'lately' : 'yet'}`, 'Add', () => importView(old[0].id));
  return null;
}
function home() {
  const all = txs(), l = pick.acc ? all.filter(x => x.from === pick.acc || x.to === pick.acc) : all, P = prices(), A = accs().filter(isCash), one = pick.acc && R[pick.acc], cash = (one ? [{ id: pick.acc, ...one }] : A).reduce((t, a) => t + C.balance(R, a, all), 0), inv = accs().filter(a => a.kind === 'inv').reduce((t, a) => t + worth(a, all, P), 0);
  const yms = [...new Set([today().slice(0, 7), ...all.map(x => x.d.slice(0, 7))])].sort().reverse(); if (!month) month = yms.find(m => all.some(x => x.d.startsWith(m))) || yms[0];
  const cur = l.filter(x => x.d.startsWith(month)), parts = byCat(cur).filter(c => c[1] > 0), set = p => { Object.assign(pick, p); shown = 40; render(); };
  const got = sum(cur.filter(x => x.type === 'in' && !isSpend(x.cat))), put = cur.reduce((t, x) => t + (x.type === 'move' ? (R[x.to]?.kind === 'inv' ? x.a : 0) - (R[x.from]?.kind === 'inv' ? x.a : 0) : 0), 0);
  const nDays = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate(), days = Array.from({ length: nDays }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`), dv = days.map(d => Math.max(0, spent(cur.filter(x => x.d === d && (!pick.cat || x.cat === pick.cat))))), dm = Math.max(1, ...dv);
  const ms = Array.from({ length: 6 }, (_, i) => C.addMonths(month > C.addMonths(yms[0], -5) ? yms[0] : C.addMonths(month, 5), i - 5)), mv = ms.map(m => Math.max(0, spent(l.filter(x => x.d.startsWith(m) && (!pick.cat || x.cat === pick.cat))))), mm = Math.max(1, ...mv), list = h('div');
  const short = p => p >= 1e7 ? '₹' + (p / 1e7).toFixed(1).replace('.0', '') + 'L' : p >= 1e5 ? '₹' + (p / 1e5).toFixed(p < 1e6 ? 1 : 0).replace('.0', '') + 'k' : p ? money(Math.round(p / 100) * 100) : '';
  const short0 = () => view === 'home' && (L.layout === 'tabs' || L.order.filter(k => !L.off.includes(k)).at(-1) !== 'entries') && !pick.q && !pick.cat && !pick.day && (!pick.all || L.layout === 'tabs');
  const draw = () => {
    const q = pick.q.toLowerCase().trim(), f = (q ? l : cur).filter(x => (!q || `${x.n} ${x.p || ''} ${x.cat || ''} ${x.a / 100}`.toLowerCase().includes(q)) && (!pick.cat || x.cat === pick.cat) && (!pick.day || q || x.d === pick.day)).sort((a, b) => b.d.localeCompare(a.d) || (b.c || 0) - (a.c || 0)), out = []; let d, ul;
    if (q) out.push(h('p.soft', { style: 'margin-top:.75rem' }, `${plural(f.length, 'entry', 'entries')} in all months, ${money(Math.max(0, spent(f)))} spent.`));
    const lim = short0() ? 6 : shown; for (const x of f.slice(0, lim)) { if (x.d !== d) { d = x.d; out.push(h('h2.day', {}, dayName(d)), ul = h('ul.list')); } ul.append(txRow(x)); }
    if (!f.length && !q) out.push(h('p.soft', { style: 'margin-top:1rem' }, 'Nothing here yet. Tap + to add a payment.')); if (f.length > lim) out.push(h('button.more', { type: 'button', onclick: () => { if (short0()) { if (L.layout === 'tabs') return openView('entries'); pick.all = true; } else shown += 80; draw(); } }, short0() ? `See all ${f.length}` : 'Show more')); list.replaceChildren(...out);
  }; draw();
  const seen = [pick.cat && [pick.cat, () => set({ cat: '' })], pick.day && [dayName(pick.day), () => set({ day: '' })]].filter(Boolean);
  const back = owed(all).reduce((t, [, v]) => t + v, 0), out = spent(cur), at = yms.indexOf(month), go = n => () => { month = yms[at + n]; set({ day: '' }); }, B = R.budget || {}, most = Math.max(1, ...parts.map(p => p[1])), line = [inv ? ['With investments ', h('span.num', {}, round(cash + inv))] : 'in all your accounts', back ? [back > 0 ? ', to get back ' : ', you owe ', h('span.num', {}, round(Math.abs(back)))] : ''];
  const budget = () => { if (!(B.all > 0) || pick.acc) return null; const left = B.all - out, now1 = month === today().slice(0, 7), dl = nDays - +today().slice(8) + 1; return h('section' + (left < 0 ? '.over' : ''), {}, h('button', { type: 'button', style: 'width:100%', onclick: budgetSheet }, h('div.split', {}, h('span', {}, left >= 0 ? 'Left to spend' : 'Over budget'), h('b.num' + (left < 0 ? '.out' : ''), {}, round(Math.abs(left)))), h('div.track', {}, h('i', { style: `width:${Math.min(100, Math.max(0, out / B.all * 100))}%` })), h('div.split.soft.small', {}, h('span', {}, `${round(out)} of ${round(B.all)}`), now1 && left > 0 ? h('span', {}, `${round(left / dl)} a day`) : null))); };
  const legend = parts.map(([t, v]) => { const lim = B.cats?.[t]; return h('button' + (pick.cat && pick.cat !== t ? '.dim' : ''), { type: 'button', 'aria-pressed': String(pick.cat === t), onclick: () => set({ cat: pick.cat === t ? '' : t }) }, catMark(t), h('span', {}, t), h('b.num' + (lim && v > lim ? '.out' : ''), {}, round(v)), lim ? h('small.soft', {}, `of ${round(lim)}`) : null, L.chart === 'bars' || lim ? h('div.track', {}, h('i', { style: `--c:${hue(t)};width:${lim ? Math.min(100, v / lim * 100) : v / most * 100}%` })) : null); });
  const chosen = parts.find(p => p[0] === pick.cat), pie = L.chart === 'ring' ? h('div.pie', {}, ring(parts.map(([t, v]) => ({ t, v, c: hue(t), dim: pick.cat && pick.cat !== t })), p => set({ cat: pick.cat === p.t ? '' : p.t })), h('div', {}, h('b.num', {}, round(chosen ? chosen[1] : out)), h('span', {}, chosen ? chosen[0] : 'spent'))) : null;
  const accRow = () => h('div.accs', { role: 'group', 'aria-label': 'Account' }, [['', 'All'], ...A.map(a => [a.id, a.name])].map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(pick.acc === id), onclick: () => set({ acc: id }) }, t)));
  const avg = out / (month === today().slice(0, 7) ? +today().slice(8) : nDays), tiles = L.layout === 'tiles', stats = [['In', got, 'in'], ['Out', out, 'out'], ['Invested', put, 'inv'], ...(tiles ? [B.all > 0 && !pick.acc ? [B.all < out ? 'Over budget' : 'Left to spend', Math.abs(B.all - out), B.all < out ? 'out' : ''] : ['Spent a day', avg, '']] : [])];
  const make = {
    month: () => h('section.month', {}, h('button', { type: 'button', 'aria-label': 'Earlier month', disabled: at >= yms.length - 1, onclick: go(1) }, icon('prev')), h('select', { 'aria-label': 'Month', onchange: e => { month = e.target.value; set({ day: '' }); } }, yms.map(m => h('option', { value: m, selected: m === month }, monthName(m)))), h('button', { type: 'button', 'aria-label': 'Later month', disabled: at <= 0, onclick: go(-1) }, icon('next'))),
    trio: () => h('section.trio', {}, stats.map(([t, v, c]) => h('div', {}, h('span', {}, t), h('b.num' + (c ? '.' + c : ''), {}, round(v))))),
    budget: () => tiles ? null : budget(),
    chart: () => parts.length && L.chart !== 'none' ? h('section.chart', {}, h('div.ring', {}, pie, h('div.legend', {}, legend))) : null,
    trends: () => !parts.length ? null : h('section.trends', {}, h('details', { open: pick.open ?? (L.trends || view === 'charts'), ontoggle: e => { pick.open = e.target.open; } }, h('summary', {}, 'Day by day and month by month'), h('p.cap', {}, `${pick.cat || 'Spending'} each day`), h('div.days', { role: 'group', 'aria-label': 'Spending each day' }, days.map((d, i) => h('button', { type: 'button', title: `${dayName(d)}: ${money(dv[i])}`, 'aria-label': `${dayName(d)}: ${money(dv[i])}`, 'aria-pressed': String(pick.day === d), onclick: () => set({ day: pick.day === d ? '' : d }) }, h('i', { style: `height:${dv[i] / dm * 100}%${pick.cat ? ';--c:' + hue(pick.cat) : ''}` })))), h('div.scale', { 'aria-hidden': 'true' }, [1, 8, 15, 22, nDays].map(n => h('span', {}, String(n)))),
      h('p.cap', {}, `${pick.cat || 'Spending'} each month`), h('div.months', { role: 'group', 'aria-label': 'Spending each month' }, ms.map((m, i) => h('button', { type: 'button', 'aria-label': `${monthName(m)}: ${money(mv[i])}`, 'aria-pressed': String(m === month), onclick: () => { month = m; set({ day: '' }); } }, short(mv[i]), h('i', { style: `height:${mv[i] / mm * 68}%` }), monthName(m, 1)))))),
    entries: () => h('section.entries', {}, h('div.find', {}, h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search all entries', value: pick.q, oninput: e => { pick.q = e.target.value; shown = 40; draw(); } })), h('div.chips', {}, seen.map(([t, on]) => h('button.tag', { type: 'button', 'aria-label': 'Stop showing only ' + t, onclick: on }, t, ' ×'))), list)
  };
  if (view !== 'home') { const only = view === 'charts' ? ['month', 'chart', 'trends'] : ['month', 'entries']; return [h('section.first.slim', {}, top(view === 'charts' ? 'Charts' : 'Entries'), A.length > 1 ? accRow() : null), ...only.map(k => make[k]())]; }
  const keys = L.order.filter(k => !L.off.includes(k) && !(L.layout === 'tabs' && (k === 'chart' || k === 'trends'))), secs = keys.map((k, n) => { const e = make[k](); if (e) e.style.order = n + 1; return [k, e]; }).filter(x => x[1]);
  const hero = h('section.first', {}, top('Bahi'), h('p.big', {}, round(cash)), h('p.soft', {}, one ? `in ${one.name}` : line), A.length > 1 ? accRow() : null, nudge());
  if (L.wide === 'two' && secs.length > 2) return [hero, h('div.col', {}, secs.filter(([k]) => k !== 'entries').map(x => x[1])), h('div.col', {}, secs.filter(([k]) => k === 'entries').map(x => x[1]))];
  return [hero, ...secs.map(x => x[1])];
}
const sort3 = a => a.code ? 'Mutual funds' : a.wt || /gold/i.test(a.name) ? 'Gold' : 'Other';
function investments() {
  const l = txs(), P = prices(), H = accs().filter(a => a.kind === 'inv').map(a => [a, C.holding(R, a, l, P[a.id])]).sort((a, b) => b[1].value - a[1].value), v = H.reduce((t, x) => t + x[1].value, 0), put = H.reduce((t, x) => t + x[1].put, 0), T = { Gold: '#d99300', 'Mutual funds': hue('Transport'), Other: hue('Other') }, TI = { Gold: 'gold', 'Mutual funds': 'inv', Other: 'box' }, m = {}, pc = (a, b) => b ? `${a >= b ? '+' : '−'}${(Math.abs(a - b) / b * 100).toFixed(1)}%` : '', cl = (a, b) => a >= b ? 'in' : 'out';
  for (const [a, x] of H) m[sort3(a)] = (m[sort3(a)] || 0) + x.value; const parts = Object.entries(m).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  return [h('section.first', {}, top('Investments'), h('p.big', {}, round(v)), H.length ? h('p.num.' + cl(v, put), {}, `${v >= put ? '+' : '−'}${round(Math.abs(v - put))} (${pc(v, put)})`) : h('p.soft', {}, 'Tap + to add a fund, gold or a deposit. Mutual fund values update by themselves.')),
    parts.length > 1 ? h('section', {}, h('div.ring', {}, L.chart === 'ring' ? h('div.pie', {}, ring(parts.map(([t, x]) => ({ t, v: x, c: T[t] })))) : null, h('div.legend', {}, parts.map(([t, x]) => h('div.row', { style: 'min-height:2.25rem;padding:0' }, mark(T[t], TI[t]), h('div.g', {}, t), h('span.num.soft', {}, round(x))))))) : null,
    H.length ? h('section', {}, h('ul.list', {}, H.map(([a, x]) => h('li', {}, h('button.row', { type: 'button', onclick: () => holdingView(a.id) }, mark(T[sort3(a)], TI[sort3(a)]), h('div.g', {}, h('b', {}, a.name), h('span', {}, `${x.units != null ? (x.est ? 'about ' : '') + qty(a, x.units) + ', ' : ''}put in ${money(x.put)}`)), h('div.amt', {}, round(x.value), h('small.' + cl(x.value, x.put), {}, pc(x.value, x.put)))))))) : null].filter(Boolean);
}
function holdingView(id) {
  const a = { id, ...R[id] }, l = txs(), x = C.holding(R, a, l, navs[a.code]?.list), mine = l.filter(t => t.from === id || t.to === id).sort((p, q) => q.d.localeCompare(p.d) || (q.c || 0) - (p.c || 0)), up = x.value >= x.put, line = (t, v) => h('div.row', { style: 'min-height:2.5rem;padding:0;border-bottom:1px solid var(--line)' }, h('span.g.soft', {}, t), h('span.num', {}, v));
  dialog(h('div.stack', {}, h('div.head', {}, h('h2', {}, a.name), btn('Close', closeDlg, '.bare')), h('div', {}, h('p.big', {}, round(x.value)), h('p.num.' + (up ? 'in' : 'out'), {}, `${up ? '+' : '−'}${money(Math.abs(x.value - x.put))}${x.put ? ` (${(Math.abs(x.value - x.put) / x.put * 100).toFixed(1)}%)` : ''}`)),
    h('div', {}, line('Put in', money(x.put)), x.units != null ? line(a.wt ? 'Weight' : 'Units', (x.est ? 'about ' : '') + qty(a, x.units)) : null, x.price ? line(a.wt ? 'Price per gram' : 'Price per unit', `${money(Math.round(x.price * 100))}, ${dayName(x.on)}`) : a.code ? line('Price', 'Waiting for today’s price') : null),
    x.est ? h('p.soft.small', {}, `${plural(x.est, 'payment')} below ${x.est === 1 ? 'has' : 'have'} no ${a.wt ? 'weight' : 'units'} entered, so ${x.est === 1 ? 'it is' : 'they are'} estimated. Open one to add the exact figure.`) : null,
    btn('Add money', () => invest(id), '.main.wide'), sips(id).map(s => btn(`SIP: ${money(s.tx.a)} on the ${nth(s.day)} from ${accName(s.tx.from)}`, () => sipSheet(id, s.id), '.wide')), sips(id).length ? null : btn('Set up a SIP', () => sipSheet(id), '.wide'), btn(a.wt ? 'Update price or details' : 'Edit details', () => accDialog(id), '.wide'), mine.length ? h('ul.list', {}, mine.slice(0, 60).map(txRow)) : null));
}
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const sips = id => live(R, 'rec').filter(r => r.tx.to === id);
function sipSheet(id, rid) { // a monthly payment into one investment, added by itself on its day
  const r = rid ? R[rid] : null, last = txs().filter(x => x.to === id).sort((a, b) => b.d.localeCompare(a.d))[0], err = h('p.err'), extra = h('div'), now1 = h('input', { type: 'checkbox' });
  const amt = h('input', { type: 'text', inputmode: 'decimal', required: true, placeholder: '0', 'aria-label': 'Amount in rupees', value: r ? r.tx.a / 100 + '' : last ? last.a / 100 + '' : '' }), from = h('select', {}, accs().filter(isCash).map(a => h('option', { value: a.id, selected: a.id === (r?.tx.from || last?.from || usual()) }, a.name))), d0 = r?.day || +(last?.d.slice(8) || today().slice(8)), day = h('select', { onchange: () => late() }, Array.from({ length: 31 }, (_, i) => h('option', { value: i + 1, selected: i + 1 === d0 }, nth(i + 1)))), ym = today().slice(0, 7);
  const late = () => extra.replaceChildren(...(!r && +day.value <= +today().slice(8) ? [h('label.check', {}, now1, h('span', {}, `Also add this month’s, dated ${nth(+day.value)} ${monthName(ym, 1)}.${`${ym}-${day.value.padStart(2, '0')}` < (R[id].bd || '') ? ' Your holding was set after that day, so it is taken as already included and only the bank balance changes.' : ''}`))] : [])); late();
  dialog(h('form', { onsubmit: e => { e.preventDefault(); const a = Math.abs(C.toPaise(amt.value) || 0); if (!a) return err.textContent = 'Enter an amount, such as 500.'; const passed = +day.value <= +today().slice(8);
      commit({ [rid || uid() + 'r']: { ...(r || { k: 'rec', start: passed && !now1.checked ? C.addMonths(ym, 1) : ym }), day: +day.value, tx: { type: 'move', a, n: r?.tx.n || 'SIP', from: from.value, to: id } } }, true); runRepeats(); render(); toast('SIP saved'); holdingView(id); } },
    h('div.head', {}, h('h2', {}, `SIP in ${R[id].name}`), btn('Back', () => holdingView(id), '.bare')), h('label.cash', {}, h('span', {}, '₹'), amt), h('div.two', {}, h('label.f', {}, 'Paid from', from), h('label.f', {}, 'Day of the month', day)), extra, h('p.soft.small', {}, 'It is added when you open Bahi on or after that day, with the right date. In a shorter month it falls on the last day. If a payment did not go through, delete that entry.'), err,
    h('button.btn.main.wide', {}, 'Save SIP'), r ? btn('Stop this SIP', () => { commit({ [rid]: { ...r, x: 1 } }); toast('SIP stopped. Past entries stay.'); holdingView(id); }, '.bare.wide') : null)); if (!r && !last) amt.focus();
}
function invest(id) { const H = accs().filter(a => a.kind === 'inv'); if (!H.length) return accDialog(null, 'inv'); edit(null, { type: 'move', from: usual(), to: id || H[0].id, invest: 1 }); }
function welcome() {
  const on = new Set(), chips = h('div.chips'), pool = ['SBI', 'Canara', 'Federal', 'HDFC', 'ICICI', 'Axis', 'Kotak', 'Cash'];
  const dc = () => chips.replaceChildren(...pool.map(n => h('button', { type: 'button', 'aria-pressed': String(on.has(n)), onclick: () => { on.has(n) ? on.delete(n) : on.add(n); dc(); } }, n)), h('button', { type: 'button', onclick: () => dialog(form1('Another bank', 'Name', v => { pool.splice(-1, 0, v); on.add(v); dc(); })) }, 'Another')); dc();
  return [h('section.first', {}, top('Bahi'), h('h2', { style: 'margin:1.5rem 0 .25rem' }, 'Which accounts do you use?'), h('p.soft', {}, 'You can set their balances later.')), h('section', {}, chips, h('div.stack', { style: 'margin-top:1.5rem' }, btn('Start', () => {
    const ch = {}; let o = 0; for (const n of pool.filter(n => on.has(n))) ch[uid() + o] = { k: 'acc', name: n, kind: n === 'Cash' ? 'cash' : 'bank', bal: 0, ...(n === 'Cash' ? { bd: today(), bt: now() } : {}), o: o++ }; if (!o) return toast('Pick at least one account.'); commit(ch); }, '.main.wide'), btn('I have a data file', pickFile, '.wide')))];
}
const form1 = (title, label, ok, val = '') => { const i = h('input', { type: 'text', required: true, value: val }); return h('form', { onsubmit: e => { e.preventDefault(); if (i.value.trim()) { closeDlg(); ok(i.value.trim()); } } }, h('h2', {}, title), h('label.f', {}, label, i), h('div.acts', {}, h('button.btn.main', {}, 'Save'), btn('Cancel', closeDlg))); };

// ---------- sorting unknown payees ----------
function sortView(skip = []) {
  const g = {}; for (const x of txs()) if (x.s) (g[x.type + C.key(x.p || x.n) + (MANY.test(x.p) ? x.id : '')] ||= []).push(x);
  const L = Object.entries(g).filter(([k]) => !skip.includes(k)).sort((a, b) => sum(b[1]) - sum(a[1])); if (!L.length) { closeDlg(); return toast(skip.length ? 'That is all for now.' : 'Everything is sorted.'); }
  const [k, xs] = L[0], t = xs[0].type, m = {}; for (const x of txs()) if (!x.s && x.cat) m[x.cat] = (m[x.cat] || 0) + 1;
  const file = (xs, p) => { const ch = {}; for (const { id, ...x } of xs) { const y = { ...R[id], ...p(x) }; delete y.s; if (y.type === 'move') delete y.cat; ch[id] = y; const j = C.absorb({ ...R, ...ch }, id, y); if (j) { ch[id] = { ...y, b: [...(y.b || []), ...R[j].b] }; ch[j] = { ...R[j], x: 1 }; } } Object.assign(ch, learn({ ...xs[0], ...ch[xs[0].id] }, t)); commit(ch); sortView(skip); };
  const best = [...cats('out')].filter(c => c !== 'Unaccounted').sort((a, b) => (m[b] || 0) - (m[a] || 0)), show = t === 'in' ? [...cats('in'), ...best.slice(0, 3)] : best, own = accs().filter(a => a.id !== (t === 'in' ? xs[0].to : xs[0].from)), rest = h('div.chips');
  const chip = c => h('button', { type: 'button', onclick: () => file(xs, () => ({ cat: c })) }, isSpend(c) ? catMark(c) : mark('var(--in)', 'in'), c);
  dialog(h('div.stack', {}, h('div.head', {}, h('span.soft', {}, `${L.length} left`), btn('Done for now', closeDlg, '.bare')), h('div', {}, h('h2', {}, xs[0].n), h('p.big.' + t, {}, (t === 'in' ? '+' : '−') + money(sum(xs))), h('p.soft', {}, xs.length > 1 ? `${xs.length} payments, last on ${dayName(xs.map(x => x.d).sort().at(-1))}` : dayName(xs[0].d))),
    t === 'in' ? h('p.soft', {}, 'If this is money paid back to you, choose what it was for.') : null, h('div.chips', {}, show.slice(0, 7).map(chip), h('button', { type: 'button', onclick: e => { e.target.remove(); rest.replaceChildren(...show.slice(7).map(chip), ...(t === 'in' ? best.slice(3).map(chip) : []), ...own.map(a => h('button', { type: 'button', onclick: () => file(xs, x => ({ type: 'move', from: t === 'in' ? a.id : x.from, to: t === 'in' ? x.to : a.id })) }, a.kind === 'owe' ? `${t === 'in' ? 'Paid back by' : 'Lent to'} ${a.name}` : `${t === 'in' ? 'From' : 'To'} my ${a.name}`)), ...(t === 'out' ? [h('button', { type: 'button', onclick: () => { const id = uid(); commit({ [id]: { k: 'acc', kind: 'owe', name: xs[0].n, bal: 0, o: 99 } }, true); file(xs, x => ({ type: 'move', from: x.from, to: id })); } }, 'I lent this')] : [])); } }, 'More')), rest, btn('Skip', () => sortView([...skip, k]), '.bare')));
}

// ---------- editing one entry ----------
function edit(id, seed) {
  const x = id ? { ...R[id] } : { k: 'tx', a: 0, d: today(), n: '', type: 'out', cat: cats('out')[0], from: usual(), ...seed }, putting = x.invest, rec = x.rec && R[x.rec] && !R[x.rec].x ? x.rec : null, T = [['out', 'Spent', '--c:var(--out)'], ['in', 'Received', '--c:var(--in)'], ['move', 'Transfer', '--c:var(--inv)']]; delete x.invest; let type = x.type, chose = !!id || !!seed?.cat, cat, from, to;
  const amt = h('input', { type: 'text', inputmode: 'decimal', required: true, placeholder: '0', 'aria-label': 'Amount in rupees', value: x.a ? String(x.a / 100) : '' }), n = h('input.line', { type: 'text', placeholder: 'What was it for?', 'aria-label': 'What was it for?', value: x.n || '', autocapitalize: 'sentences', oninput: () => guess() }), d = h('input', { type: 'date', required: true, value: x.d }), rep = h('input', { type: 'checkbox', checked: !!rec }), rest = h('div.stack'), err = h('p.err'), seg = h('div.seg'), box = h('div'), qbox = h('div'), q = h('input', { type: 'text', inputmode: 'decimal', value: x.q ? String(x.q) : '', placeholder: 'If you know it' });
  const held = () => type === 'move' ? [to.value, from.value].map(i => ({ id: i, ...R[i] })).find(a => a.kind === 'inv') : null;
  const drawQ = () => { const a = held(), t = d.value; qbox.replaceChildren(...(a && (a.wt || a.code) ? [h('label.f', {}, a.wt ? 'Weight in grams' : 'Units', q)] : []), ...(a && t && a.bd && t < a.bd ? [h('p.soft.small', { style: 'margin-top:.5rem' }, `You set what you hold in ${a.name} on ${dayName(a.bd)}. This is dated before that, so it is taken as already included there.`)] : [])); };
  const opts = (l, v) => l.map(([k, t]) => h('option', { value: k, selected: k === v }, t)), A = f => accs().filter(f).map(a => [a.id, a.name]);
  const guess = () => { if (chose || type === 'move') return; const p = C.parseEntry(`1 ${n.value}`, { accs: [], R, today: today(), from: '' }); if (p?.cat && p.type === type) { if ([...cat.options].some(o => o.value === p.cat)) cat.value = p.cat; } };
  const draw = () => {
    const def = type === 'in' ? cats('in')[0] : cats('out')[0], cv = (type === 'in' ? [...cats('in'), ...cats('out')] : cats('out')).includes(x.cat) && (type === x.type) ? x.cat : def;
    cat = h('select', { onchange: () => { chose = true; if (cat.value === '+') { cat.value = def; newCat(); } } }, type === 'in' ? [h('optgroup', { label: 'Income' }, opts(cats('in').map(c => [c, c]), cv)), h('optgroup', { label: 'Money paid back for' }, opts(cats('out').map(c => [c, c]), cv))] : opts(cats('out').map(c => [c, c]), cv), h('option', { value: '+' }, 'New category'));
    const any = type === 'move' ? A(() => true) : A(isCash); from = h('select', {}, opts(putting ? A(isCash) : any, x.from || usual())); to = h('select', {}, opts(putting ? A(a => a.kind === 'inv') : any, x.to || (type === 'move' ? any.find(a => a[0] !== (x.from || usual()))?.[0] : usual())));
    seg.replaceChildren(...T.map(([k, t, c]) => h('button', { type: 'button', style: c, 'aria-pressed': String(type === k), onclick: () => { type = k; draw(); guess(); } }, t)));
    from.onchange = to.onchange = d.onchange = drawQ; drawQ();
    rest.replaceChildren(h('div.two', {}, type === 'move' ? putting ? [h('label.f', {}, 'Put into', to), h('label.f', {}, 'Paid from', from)] : [h('label.f', {}, 'From', from), h('label.f', {}, 'To', to)] : [h('label.f', {}, 'Category', cat), h('label.f', {}, 'Account', type === 'in' ? to : from)]));
  };
  const newCat = () => { const i = h('input', { type: 'text', placeholder: 'Category name', 'aria-label': 'New category name' }), f = type === 'in' ? 'earn' : 'spend'; box.replaceChildren(h('div.acts', {}, i, btn('Add category', () => { const c = i.value.trim(); if (!c || cats(type).includes(c)) return; pref({ [f]: [...(R.pref?.[f] || []), c] }); x.cat = c; x.type = type; draw(); box.replaceChildren(); }))); i.focus(); };
  draw(); const quick = L.quick && !id && !putting && !seed?.a ? frequent() : [];
  dialog(h('form', { onsubmit: e => {
    e.preventDefault(); const a = Math.abs(C.toPaise(amt.value) || 0); if (!a) return err.textContent = 'Enter an amount, such as 250.';
    if (type === 'move' && from.value === to.value) return err.textContent = 'Choose two different accounts.';
    const y = { ...x, type, a, d: d.value, n: n.value.trim() }; delete y.cat; delete y.from; delete y.to; delete y.s; delete y.q; const hq = held(), qn = parseFloat(q.value.replace(/,/g, '')); if (hq && (hq.wt || hq.code) && q.value.trim()) { if (!(qn > 0)) return err.textContent = hq.wt ? 'Enter the weight as a number, such as 0.37.' : 'Enter the units as a number, such as 3.05.'; y.q = qn; } if (type !== 'in') y.from = from.value; if (type !== 'out') y.to = to.value; if (type !== 'move') y.cat = cat.value; if (!id) y.c = now();
    const nid = id || uid(), ch = { [nid]: y }, j = C.absorb(R, nid, y), old = before([nid]); if (j) { y.b = [...(y.b || []), ...R[j].b]; ch[j] = { ...R[j], x: 1 }; }
    if ((!id || x.cat !== y.cat || x.n !== y.n || x.type !== y.type || x.to !== y.to) && (y.n || y.p) && !(type === 'move' && !id && !y.n)) Object.assign(ch, learn(y, x.type));
    if (y.p) for (const o of txs()) if (o.id !== nid && o.s && C.key(o.p) === C.key(y.p) && o.type === y.type) { const { id: oid, s, ...z } = o; ch[oid] = { ...z, cat: y.cat, n: y.n }; } // other unsorted payments to this name
    if (rep.checked && !rec) { const rid = uid() + 'r', { type: t, a: a1, n: n1, cat: c1, from: f1, to: t1 } = y; y.rec = rid; ch[rid] = { k: 'rec', day: +y.d.slice(8), start: C.addMonths(y.d.slice(0, 7), 1), tx: JSON.parse(JSON.stringify({ type: t, a: a1, n: n1, cat: c1, from: f1, to: t1 })) }; } else if (!rep.checked && rec) { ch[rec] = { ...R[rec], x: 1 }; delete y.rec; }
    closeDlg(); if (!id) { if (view !== 'inv') month = y.d.slice(0, 7); pick.day = pick.cat = pick.q = ''; } commit(ch); id ? toast('Saved') : toast('Added', 'Undo', () => commit(old)); if (rep.checked && !rec) runRepeats();
  } }, putting ? h('div.head', {}, h('h2', {}, 'Add to an investment'), btn('New investment', () => accDialog(null, 'inv'), '.bare')) : seg, h('label.cash', {}, h('span', {}, '₹'), amt), quick.length ? h('div.chips', {}, quick.map(q => h('button', { type: 'button', onclick: () => { closeDlg(); month = today().slice(0, 7); add([{ ...q, d: today() }]); } }, `${q.n} ${money(q.a)}`))) : null, putting ? null : n, rest, qbox, box, h('label.f', {}, 'Date', d), putting ? h('p.soft.small', {}, 'This one entry lowers your bank balance and adds to the investment. It is not counted as spending.') : null,
    h('details', { open: !!rec }, h('summary', {}, 'More'), h('label.check', {}, rep, h('span', {}, 'Repeats every month, added on this date')), (x.b || []).length ? h('p.soft.small', {}, ((x.b || []).some(b => b[0] === 'b') ? 'Confirmed by your bank statement' : 'From your Google Pay statement') + (x.p && x.p !== x.n ? ` as “${x.p}”.` : '.')) : null, id && x.type === 'out' ? btn('I lent this, it will come back', () => dialog(form1('Who did you lend it to?', 'Name', who => { const p = accs().find(a => a.kind === 'owe' && C.key(a.name) === C.key(who)), pid = p?.id || uid(), { cat: _, s: __, ...z } = R[id]; commit({ ...(p ? {} : { [pid]: { k: 'acc', kind: 'owe', name: who, bal: 0, o: 99 } }), [id]: { ...z, type: 'move', to: pid } }); toast(`${who} owes you ${money(z.a)}`); }, x.n || ''))) : null, id ? btn('Delete this entry', () => { const old = before([id]); closeDlg(); commit({ [id]: { ...R[id], x: 1 } }); toast('Deleted', 'Undo', () => commit(old)); }) : null), err,
    h('div.stack', { style: 'gap:.25rem' }, h('button.btn.main.wide', {}, id ? 'Save' : 'Save entry'), btn('Cancel', closeDlg, '.bare.wide')))); if (!id) amt.focus();
}
function runRepeats() { const n = C.dueRepeats(R, today(), now()); if (Object.keys(n).length) commit(n); }

// ---------- accounts and investments ----------
function accDialog(id, kind) {
  const a = id ? R[id] : { k: 'acc', kind, name: '' }, l = txs(), err = h('p.err'), name = h('input', { type: 'text', required: true, value: a.name }), t = today(), num = v => { const p = C.toPaise(v); return p == null ? null : p; };
  const hide = id && btn('Remove', () => { const old = { [id]: { ...R[id] } }; closeDlg(); commit({ [id]: { ...R[id], hid: 1 } }); toast(a.name + ' removed. Its past entries stay.', 'Undo', () => commit(old)); }, '.push');
  if (a.kind === 'inv') {
    const cur = id ? C.holding(R, { id, ...a }, l, navs[a.code]?.list) : { put: 0, value: 0 }; let code = a.code || null, fund = a.fund || '', kindNow = a.code ? 'fund' : a.wt ? 'gold' : id ? 'other' : 'fund';
    const inp = (v, p = {}) => h('input', { type: 'text', inputmode: 'decimal', value: v, ...p }), u0 = cur.units != null && !cur.lost ? String(+cur.units.toFixed(4)) : '', p0 = id ? String(cur.put / 100) : '', v0 = id ? String(cur.value / 100) : '', put = inp(p0), val = inp(v0), units = inp(u0), rate = inp(a.rate ? String(a.rate / 100) : ''), box = h('div.stack'), hits = h('ul.list'), seg = h('div.seg');
    const find = h('input', { type: 'search', placeholder: 'For example parag parikh flexi direct', 'aria-label': 'Find your fund' }); let tm;
    find.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => { if (find.value.trim().length < 3) return; hits.replaceChildren(h('li.soft', {}, 'Searching')); try { const r = await (await fetch('https://api.mfapi.in/mf/search?q=' + encodeURIComponent(find.value.trim()))).json(); hits.replaceChildren(...(r.length ? r.slice(0, 12).map(f => h('li', {}, h('button.row', { type: 'button', onclick: () => { code = f.schemeCode; fund = f.schemeName; if (!name.value) name.value = fund.split(/\s+-|\(/)[0].replace(/\s+fund$/i, ''); draw(); } }, f.schemeName))) : [h('li.soft', {}, 'No fund found. Try fewer words.')])); } catch { hits.replaceChildren(h('li', {}, 'The fund price service could not be reached. Try again when you are online.')); } }, 450); };
    const draw = () => { seg.replaceChildren(...[['fund', 'Mutual fund'], ['gold', 'Gold'], ['other', 'Other']].map(([k, t]) => h('button', { type: 'button', style: '--c:var(--ink)', 'aria-pressed': String(kindNow === k), onclick: () => { kindNow = k; draw(); } }, t)));
      box.replaceChildren(...(kindNow === 'fund' ? code ? [h('p.soft', {}, fund), h('label.f', {}, 'Units you hold now', units)] : [h('label.f', {}, 'Find your fund', find), hits] : kindNow === 'gold' ? [h('div.two', {}, h('label.f', {}, 'Weight you hold now, in grams', units), h('label.f', {}, 'Price per gram', rate))] : [h('label.f', {}, 'Worth now', val)])); }; draw();
    return dialog(h('form', { onsubmit: e => { e.preventDefault(); const p = num(put.value || '0'), v = num(val.value || '0'), g = num(rate.value), u = units.value.trim() ? parseFloat(units.value.replace(/,/g, '')) : 0, hasQ = kindNow !== 'other';
      if (p == null || (kindNow === 'other' && v == null) || !(u >= 0)) return err.textContent = 'Use plain numbers, such as 25000.'; if (kindNow === 'fund' && !code) return err.textContent = 'Pick your fund from the search first.'; if (kindNow === 'gold' && !(g > 0)) return err.textContent = 'Enter the price per gram, such as 13135.';
      const moved = !id || put.value !== p0 || (hasQ ? units.value !== u0 : val.value !== v0) || kindNow !== (a.code ? 'fund' : a.wt ? 'gold' : 'other') || (kindNow === 'fund' && code !== a.code); if (moved && id && cur.lost && !units.value.trim() && hasQ) return err.textContent = kindNow === 'gold' ? 'Enter the weight you hold now.' : 'Enter the units you hold now.';
      const y = { ...a, name: name.value.trim(), o: a.o ?? accs().length, code: kindNow === 'fund' ? code : null, fund: kindNow === 'fund' ? fund : '', wt: kindNow === 'gold' ? 1 : 0 }; if (kindNow === 'gold' && g !== a.rate) Object.assign(y, { rate: g, rd: t });
      if (moved) Object.assign(y, { put: p, units: hasQ ? u : 0, bal: kindNow === 'other' ? v : kindNow === 'gold' ? Math.round(u * g) : p, bd: t, bt: now() }); // only changed figures reset what you hold
      commit({ [id || uid()]: y }); closeDlg(); toast('Saved'); loadNavs(); } }, h('h2', {}, id ? a.name : 'New investment'), seg, box, h('label.f', {}, 'Name', name), h('label.f', {}, 'Total you have put in so far', put), id ? null : h('p.soft.small', {}, 'Enter what you already hold today. No payment is recorded for it. After this, tap + to add money.'), err, h('div.acts', {}, h('button.btn.main', {}, 'Save'), btn('Cancel', closeDlg), hide)));
  }
  const cur = id ? C.balance(R, { id, ...a }, l) : 0, bal = h('input', { type: 'text', inputmode: 'decimal', value: id ? String(cur / 100) : '' }), gap = h('input', { type: 'checkbox', checked: true }), msg = h('div'), use = h('input', { type: 'checkbox', checked: id ? usual() === id : !accs().length });
  bal.oninput = () => { const v = num(bal.value); msg.replaceChildren(...(id && v != null && v !== cur ? [h('label.check', {}, gap, h('span', {}, v < cur ? `${money(cur - v)} is missing. Record it as unaccounted spending, so your totals stay right.` : `${money(v - cur)} extra. Record it as other income.`))] : [])); };
  dialog(h('form', { onsubmit: e => { e.preventDefault(); const v = num(bal.value || '0'); if (v == null) return err.textContent = 'Use a plain number, such as 12500.'; const aid = id || uid(), ch = {};
    if (!id || v !== cur || a.name !== name.value.trim()) ch[aid] = { ...a, name: name.value.trim(), o: a.o ?? accs().length, ...((!id && bal.value.trim()) || (id && v !== cur) ? { bal: v, bd: t, bt: now() + 1, bs: 0 } : {}) };
    if (id && v !== cur && gap.checked) ch[uid()] = { k: 'tx', type: v < cur ? 'out' : 'in', a: Math.abs(v - cur), d: t, n: v < cur ? 'Unaccounted' : 'Found extra', cat: v < cur ? 'Unaccounted' : 'Other income', [v < cur ? 'from' : 'to']: aid, c: now(), ...(v < cur ? { gap: a.bd || t } : {}) };
    if (use.checked) ch.pref = { ...(R.pref || { k: 'pref' }), acc: aid }; closeDlg(); commit(ch); toast('Saved'); } },
    h('h2', {}, id ? a.name : 'Add an account'), h('label.f', {}, 'Name', name), h('label.f', {}, id ? 'Real balance right now' : 'Balance right now', bal), msg, h('label.check', {}, use, h('span', {}, 'I usually pay from this account')), err, h('div.acts', {}, h('button.btn.main', {}, 'Save'), id && a.kind === 'bank' && btn('Add statement', () => importView(id)), btn('Cancel', closeDlg), hide)));
}
async function loadNavs(force) {
  let ch = false;
  for (const a of accs()) if (a.code && (force || !(navs[a.code]?.at > now() - 6 * 36e5) || navs[a.code].from > a.bd)) try {
    const from = C.addDays(a.bd, -10), j = await (await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(a.code)}?startDate=${from}&endDate=${today()}`)).json();
    const list = (j.data || []).map(r => [C.parseDate(r.date), parseFloat(r.nav)]).filter(r => r[0] && r[1] > 0 && r[0] >= from).sort((x, y) => x[0].localeCompare(y[0]));
    if (list.length) { navs[a.code] = { at: now(), from: a.bd, list }; ch = true; }
  } catch {}
  if (ch) { LS.set('navs', navs); stale = true; refresh(); }
}

// ---------- statements ----------
let pdfjs;
async function readFile(f, pass) {
  const buf = await f.arrayBuffer(), b = new Uint8Array(buf);
  if (b[0] === 37 && b[1] === 80 && b[2] === 68) {
    pdfjs ||= await import('./vendor/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.mjs';
    let doc; try { doc = await pdfjs.getDocument({ data: b, password: pass || '', isEvalSupported: false }).promise; } catch (e) { if (e.name === 'PasswordException') throw Object.assign(Error(pass ? 'That password did not open the file.' : ''), { locked: true }); throw Error('This PDF could not be opened. Download it again from your bank.'); }
    const pages = []; for (let i = 1; i <= doc.numPages; i++) { const p = await doc.getPage(i), vp = p.getViewport({ scale: 1 }), t = await p.getTextContent(); pages.push(t.items.filter(q => q.str).map(q => { const [x, y] = vp.convertToViewportPoint(q.transform[4], q.transform[5]); return { s: q.str, x, y, w: q.width }; })); }
    return C.isGpay(pages) ? C.parseGpay(pages) : C.parsePdf(pages);
  }
  if (!window.XLSX) await new Promise((ok, no) => document.head.append(h('script', { src: 'vendor/xlsx.full.min.js', onload: ok, onerror: () => no(Error('The spreadsheet reader did not load. Check your connection.')) })));
  let wb; try { wb = XLSX.read(b, { type: 'array', raw: true, cellDates: false }); } catch (e) { throw Error(/password|encrypt/i.test(e.message) ? 'This spreadsheet has a password, which cannot be opened here. Download the statement as PDF instead. PDFs with a password work.' : 'This file could not be read. Download the statement as PDF, Excel or CSV.'); }
  let last; for (const n of wb.SheetNames) try { const r = C.parseGrid(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' })); if (r.rows.length) return r; } catch (e) { last = e; }
  throw last || Error('No payments were found in this file.');
}
function importView(acc, shared) {
  const banks = accs().filter(a => a.kind === 'bank'), file = h('input', { type: 'file', accept: '.pdf,.csv,.xls,.xlsx,.txt' }), body = h('div.stack'), label = h('label.drop', {}, file, h('b', {}, 'Choose your statement'), h('span.soft', {}, 'From Google Pay or your bank. PDF, Excel or CSV. It is read on this device and not uploaded.'));
  if (!banks.length) return toast('Add a bank account first.');
  file.onchange = () => file.files[0] && take(file.files[0]);
  label.ondragover = e => { e.preventDefault(); label.classList.add('on'); }; label.ondragleave = () => label.classList.remove('on'); label.ondrop = e => { e.preventDefault(); label.classList.remove('on'); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); };
  async function take(f, typed) {
    body.replaceChildren(h('p.soft', {}, 'Reading ' + f.name)); const keep = LS.get('pw') || [];
    for (const p of typed != null ? [typed] : ['', ...keep]) try { const r = await readFile(f, p); if (typed && keepPw.checked) LS.set('pw', [...new Set([typed, ...keep])].slice(0, 8)); return show(r); } catch (e) { if (e.locked) { ask(f, typed != null ? e.message : ''); if (typed != null) return; } else { console.error(e); return body.replaceChildren(h('p.err', {}, e.message), h('p.soft', {}, 'Nothing was changed.')); } }
  }
  const keepPw = h('input', { type: 'checkbox', checked: disk === localStorage });
  const ask = (f, msg) => { const i = h('input', { type: 'password', autocomplete: 'off', required: true }); body.replaceChildren(h('form', { onsubmit: e => { e.preventDefault(); take(f, i.value); } }, h('label.f', {}, 'Password for this PDF. Your bank says what it is in the email or on the download page.', i), h('label.check', {}, keepPw, h('span', {}, 'Remember it on this device')), msg && h('p.err', {}, msg), h('button.btn.main', {}, 'Open'))); i.focus(); };
  function showGpay(g) {
    const labels = [...new Set(g.rows.flatMap(r => [r.label, r.self].filter(Boolean)))], map = Object.fromEntries(labels.map(l => [l, (R.pref?.gp?.[l] && !R[R.pref.gp[l]]?.x && R.pref.gp[l]) || C.whose(accs(), l)])), res = h('div.stack');
    const draw = () => {
      if (labels.some(l => !map[l])) return res.replaceChildren(h('p.err', {}, 'Choose which of your accounts each bank is.'));
      const p = C.planGpay(R, g, map, now()), k = p.count, n = Object.values(p.N).filter(x => x.k === 'tx').length;
      res.replaceChildren(...[h('div', {}, h('h2', {}, plural(g.rows.length, 'payment')), h('p.soft', {}, `${dayName(g.from)} to ${dayName(g.to)}`)),
        h('details', {}, h('summary', {}, 'What will be added'), h('ul', { style: 'padding-left:1.25rem' }, k.fresh ? h('li', {}, `${k.fresh} new`) : null, k.matched ? h('li', {}, `${k.matched} matched with what you had already recorded`) : null, k.moves ? h('li', {}, `${plural(k.moves, 'move')} between your own accounts`) : null, k.known ? h('li', {}, `${k.known} already here from an earlier statement`) : null, k.sort ? h('li', {}, `${k.sort} will need a category`) : null)),
        g.agrees ? h('p.in', {}, 'The totals agree with Google Pay’s own totals.') : h('p.err', {}, `The totals do not agree with Google Pay’s own totals${g.unread ? `, and ${plural(g.unread, 'payment')} could not be read` : ''}. Something may be missing.`),
        h('div.acts', {}, btn(n ? `Add ${plural(n, 'payment')}` : 'Done', () => { const P = R.pref || { k: 'pref' }; month = null; commit({ ...p.N, pref: { ...P, gp: { ...P.gp, ...map }, gd: P.gd > g.to ? P.gd : g.to } }); closeDlg(); done(p, null); }, '.main'), btn('Cancel', closeDlg))].filter(Boolean));
    };
    const pickers = labels.map(l => h('label.f', {}, l, h('select', { onchange: e => { map[l] = e.target.value; draw(); } }, h('option', { value: '' }, 'Choose the account'), accs().filter(isCash).map(a => h('option', { value: a.id, selected: map[l] === a.id }, a.name)))));
    body.replaceChildren(h('details', { open: labels.some(l => !map[l]) }, h('summary', {}, 'Accounts matched'), pickers), res); label.hidden = true; draw();
  }
  function show(r) {
    if (r.gpay) return showGpay(r);
    const head = C.key(r.head.slice(0, 2500)), full = { sbi: 'statebankofindia', hdfc: 'hdfcbank', icici: 'icicibank' }, hit = banks.filter(a => { const k = C.key(a.name.split(' ')[0]); return head.includes(full[k] || k + 'bank') || head.includes(k); }), id0 = acc || (hit.length === 1 ? hit[0].id : null);
    const sel = h('select', { onchange: () => draw() }, !id0 && h('option', { value: '' }, 'Choose the account'), banks.map(a => h('option', { value: a.id, selected: a.id === id0 }, a.name))), res = h('div.stack');
    const draw = () => {
      if (!sel.value) return res.replaceChildren(); const p = C.planImport(R, sel.value, r.rows, now()), k = p.count, L = r.rows, n = k.fresh + k.matched + k.moves;
      const wrong = hit.length === 1 && hit[0].id !== sel.value;
      res.replaceChildren(...[h('p', {}, `${plural(L.length, 'payment')} from ${dayName(L[0].d)} to ${dayName(L.at(-1).d)}. Closing balance ${money(L.at(-1).bal)}.`),
        h('ul', { style: 'padding-left:1.25rem' }, k.fresh ? h('li', {}, `${k.fresh} new`) : null, k.matched ? h('li', {}, `${k.matched} you had already typed, now confirmed`) : null, k.moves ? h('li', {}, `${k.moves} matched as moves between your own accounts`) : null, k.known ? h('li', {}, `${k.known} already here from an earlier statement`) : null, k.sort ? h('li', {}, `${k.sort} will need a category`) : null),
        r.bad ? h('p.err', {}, `${plural(r.bad, 'line')} did not agree with the bank’s own running balance, so an amount may have been misread. The first one is on ${dayName((L.find(q => q.bad) || L[0]).d)}. Compare it with the statement before adding.`) : L.length > 1 ? h('p.in', {}, 'Every amount agrees with the bank’s running balance.') : null,
        wrong ? h('p.err', {}, `This looks like a ${hit[0].name} statement. Check the account above.`) : null,
        n ? h('details', {}, h('summary', {}, 'Look at the payments'), h('ul.list', {}, L.slice(-80).reverse().map(q => h('li', {}, h('div.row', {}, h('div.g', {}, h('b', {}, C.readNarration(q.desc).name), h('span', {}, dayName(q.d))), h('div.amt' + (q.amt > 0 ? '.in' : ''), {}, (q.amt > 0 ? '+' : '') + money(Math.abs(q.amt)))))))) : null,
        h('div.acts', {}, btn(n ? `Add ${plural(n, 'payment')}` : 'Done', () => { commit(p.N); closeDlg(); done(p, sel.value); }, '.main'), btn('Cancel', closeDlg))].filter(Boolean));
    };
    body.replaceChildren(h('label.f', {}, 'Account', sel), res); draw();
  }
  dialog(h('div.stack', {}, h('div.head', {}, h('h2', {}, 'Add a statement'), btn('Close', closeDlg)), label, body)); if (shared) take(shared);
}
function done(p, acc) {
  if (p.missing.length) { const l = p.missing.map(id => ({ id, ...R[id] })); return dialog(h('div.stack', {}, h('h2', {}, `${plural(l.length, 'entry', 'entries')} not on the ${acc ? accName(acc) : 'Google Pay'} statement`), h('p.soft', {}, acc ? 'You typed these, but the bank does not show them. The amount may differ, or you paid from another account. Tap one to fix it.' : 'You typed these, but Google Pay does not show them. Some may be cash or automatic payments, which is fine. If one is a payment you noted with a different amount, delete it, because the real one is now here too.'), h('ul.list', {}, l.map(txRow)), h('div.acts', {}, btn('Leave them', () => { closeDlg(); }, '.main')))); }
  if (p.count.sort && acc) sortView(); else toast(`${acc ? accName(acc) : 'Google Pay'} is up to date.`);
}

// ---------- sync with a private GitHub repo ----------
const SYNC = { local: 'Not synced', busy: 'Syncing', ok: 'Synced', offline: 'Offline', error: 'Sync problem' };
let sync = { state: cfg ? 'ok' : 'local', msg: '' }, timer, busy = false, again = false;
const to64 = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 32768) o += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(o); };
const bytes = s => Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)), from64 = s => new TextDecoder().decode(bytes(s)), b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const pack = r => JSON.stringify({ app: 'ledger', version: 1, records: JSON.parse(C.stable(r)) }).replace(/\},"/g, '},\n"');
function check(o) { const r = o?.app === 'ledger' && o.records; if (!r || typeof r !== 'object' || Array.isArray(r)) throw Error('This is not a Bahi file.'); for (const x of Object.values(r)) if (!x || typeof x !== 'object' || typeof x.k !== 'string' || (x.k === 'tx' && !x.x && (!Number.isSafeInteger(x.a) || !/^\d{4}-\d\d-\d\d$/.test(x.d) || !['in', 'out', 'move'].includes(x.type)))) throw Error('Part of this Bahi file is damaged.'); return r; }
async function gh(path, opt = {}, c = cfg) {
  let r; try { r = await fetch('https://api.github.com' + path, { ...opt, cache: 'no-store', headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } }); } catch { throw Object.assign(Error('No connection. Your changes are saved here and will sync later.'), { offline: true }); }
  if (r.status === 401) throw Error('GitHub no longer accepts this access token. Make a new one and connect again.'); if (r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0')) throw Error('GitHub asks to wait a little. It will be tried again.'); return r;
}
let stale = false; function refresh() { if (stale && !$('#dlg').open && !pick.q) render(); } // never redraw while something is being typed
function setSync(s, msg = '') { sync = { state: s, msg }; const b = $('#sync'); if (b) b.textContent = SYNC[s]; }
function schedule(ms = 3000) { if (!cfg) return; clearTimeout(timer); timer = setTimeout(syncNow, ms); }
async function syncNow() {
  if (!cfg) return; if (busy) { again = true; return; } busy = true; clearTimeout(timer); setSync('busy');
  try {
    const url = `/repos/${cfg.repo}/contents/data.json`;
    for (let n = 0; ; n++) {
      const got = await gh(url); let remote = {}, sha;
      if (got.ok) { const f = await got.json(); sha = f.sha; const raw = f.content || (f.size ? (await (await gh(`/repos/${cfg.repo}/git/blobs/${sha}`)).json()).content : ''); try { if (raw) remote = check(JSON.parse(from64(raw))); } catch { throw Error('data.json in your repo could not be read, so nothing was overwritten. Restore an earlier version from its history on GitHub.'); } }
      else if (got.status !== 404) throw Error(`GitHub answered with error ${got.status}. It will be tried again.`);
      const was = C.stable(R); R = C.merge(R, remote); const cur = C.stable(R);
      if (was !== cur) { LS.set('data', R); stale = true; refresh(); loadNavs(); }
      if (cur !== C.stable(remote)) {
        const put = await gh(url, { method: 'PUT', body: JSON.stringify({ message: 'Update Bahi', content: to64(pack(R)), sha }) });
        if ((put.status === 409 || put.status === 422) && n < 4) { await new Promise(r => setTimeout(r, 400 * (n + 1))); continue; }
        if (put.status === 404 || put.status === 403) throw Error('The access token may not write to this repo. Set its Contents permission to “Read and write”.'); if (!put.ok) throw Error(`GitHub answered with error ${put.status}. It will be tried again.`);
      } break;
    } setSync('ok');
  } catch (e) { setSync(e.offline ? 'offline' : 'error', e.message); if (/again|later/.test(e.message)) timer = setTimeout(syncNow, 6e4); }
  refresh(); busy = false; if (again) { again = false; schedule(500); }
}
async function connect(repo, token) {
  repo = repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/(\.git)?\/*$/, ''); if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw Error('Write the repo as your-username/bahi-data.');
  const c = { repo, token: token.trim() }, r = await gh('/repos/' + repo, {}, c); if (!r.ok) throw Error('Could not find that repo. Check the spelling, and that the token has access to it.');
  if ((await r.json()).private !== true) throw Error('That repo is public, so anyone could read your money records. Make it private in its GitHub settings, then connect.');
  cfg = c; await syncNow(); if (sync.state !== 'ok') { const m = sync.msg; cfg = null; clearTimeout(timer); setSync('local'); throw Error(m); } LS.set('cfg', cfg); render();
}
// The token is locked with your passphrase (PBKDF2, then AES-GCM), so the locked copy can sit in the public repo.
const lockKey = async (pass, salt, n) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: n }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.trim()), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
async function lock(pass) { const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), n = 1000000; return JSON.stringify({ ledger: 1, n, salt: b64(salt), iv: b64(iv), box: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lockKey(pass, salt, n), new TextEncoder().encode(JSON.stringify(cfg)))) }); }
async function unlock(o, pass) { let t; try { t = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(o.iv) }, await lockKey(pass, bytes(o.salt), o.n), bytes(o.box)); } catch { throw Error('That passphrase is not right.'); } return JSON.parse(new TextDecoder().decode(t)); }
const locked = async () => { try { const r = await fetch('unlock.json', { cache: 'no-store' }), j = r.ok && await r.json(); return j?.ledger && j; } catch { return null; } };
function working(form, b, err, job) { form.onsubmit = async e => { e.preventDefault(); const t = b.textContent; b.disabled = true; b.textContent = 'Working'; err.textContent = ''; try { await job(); } catch (x) { err.textContent = x.message; } b.disabled = false; b.textContent = t; }; return form; }
function unlockDialog(o) {
  const p = h('input', { type: 'password', required: true, autocomplete: 'current-password' }), keep = h('input', { type: 'checkbox', checked: true }), err = h('p.err'), b = h('button.btn.main', {}, 'Unlock');
  dialog(working(h('form', {}, h('h2', {}, 'Unlock Bahi'), h('label.f', {}, 'Passphrase', p), h('label.check', {}, keep, h('span', {}, 'Stay unlocked on this device. Leave this off on a computer that is not yours.')), err, h('div.acts', {}, b, btn('Not now', closeDlg))), b, err, async () => {
    const c = await unlock(o, p.value); if (!keep.checked) { disk = sessionStorage; sessionStorage.setItem('ledger.brief', '1'); LS.set('data', R); } await connect(c.repo, c.token); closeDlg(); toast('Unlocked'); })); p.focus();
}
async function syncDialog() {
  const err = h('p.err', {}, sync.msg), o = await locked();
  if (!cfg) {
    const repo = h('input', { type: 'text', placeholder: 'your-username/bahi-data', autocapitalize: 'none', spellcheck: 'false', autocomplete: 'off', required: true }), token = h('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off', required: true }), b = h('button.btn.main', {}, 'Connect');
    if (o) return unlockDialog(o);
    return dialog(working(h('form', {}, h('h2', {}, 'Keep your data in GitHub'), h('ol.how', {}, h('li', {}, ext('https://github.com/new', 'Create a repo'), ' called bahi-data. Choose Private and tick “Add a README”.'), h('li', {}, ext('https://github.com/settings/personal-access-tokens/new', 'Create an access token'), '. Set it to no expiration. Under repository access, choose only bahi-data. Under permissions, set Contents to “Read and write”.'), h('li', {}, 'Paste both here. You do this once.')), h('label.f', {}, 'Private repo', repo), h('label.f', {}, 'Access token', token), err, h('div.acts', {}, b, btn('Close', closeDlg))), b, err, async () => { await connect(repo.value, token.value); passDialog(); }));
  }
  dialog(h('div.stack', {}, h('h2', {}, 'Sync'), h('p', {}, 'Your data is saved to data.json in ', ext('https://github.com/' + cfg.repo, cfg.repo), '.'), err, h('p.soft', {}, o ? 'Your other devices can be opened with your passphrase.' : 'No passphrase is set up yet, so another device would need the token.'), h('div.acts', {}, btn('Sync now', () => { closeDlg(); syncNow(); }, '.main'), btn(o ? 'Change passphrase' : 'Set a passphrase', passDialog), btn('Disconnect', () => { cfg = null; LS.del('cfg'); clearTimeout(timer); setSync('local'); closeDlg(); toast('Disconnected. The data on this device stays.'); }), btn('Close', closeDlg))));
}
function passDialog() {
  const p = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', required: true }), err = h('p.err'), b = h('button.btn.main', {}, 'Download unlock.json');
  const suggest = () => { const A = 'abcdefghjkmnpqrstuvwxyz', r = []; while (r.length < 16) { const v = crypto.getRandomValues(new Uint8Array(1))[0]; if (v < 230) r.push(A[v % 23]); } p.value = r.join('').replace(/(.{4})(?=.)/g, '$1-'); }; suggest();
  dialog(working(h('form', {}, h('h2', {}, 'One passphrase for all your devices'), h('p', {}, 'This locks your token into a small file. Put that file next to index.html in your public repo. Every new device then only asks for the passphrase.'), h('label.f', {}, 'Passphrase. Save it in your password manager or write it down.', p), h('p.soft.small', {}, 'Anyone can download the locked file and try to guess, so keep the suggested one or use at least five random words.'), err, h('div.acts', {}, b, btn('Suggest another', suggest), btn('Later', closeDlg))), b, err, async () => {
    if (p.value.trim().length < 16) throw Error('Use at least 16 characters.'); save('unlock.json', await lock(p.value), 'application/json'); closeDlg(); toast('Now upload unlock.json next to index.html in your public repo.'); }));
}

// ---------- settings ----------
function save(name, text, type) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function csv() { const q = s => { s = String(s ?? ''); if (/^[=+@-]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }; save(`bahi-${today()}.csv`, '\ufeffDate,Type,Amount,Name,Category,From,To\n' + txs().sort((a, b) => a.d.localeCompare(b.d)).map(x => [x.d, { in: 'Received', out: 'Spent', move: 'Moved' }[x.type], (x.a / 100).toFixed(2), q(x.n), q(x.cat), q(x.from && accName(x.from)), q(x.to && accName(x.to))].join(',')).join('\n'), 'text/csv'); }
function pickFile() { const f = h('input', { type: 'file', accept: '.json', onchange: async () => { try { const r = check(JSON.parse(await f.files[0].text())); R = C.adopt(R, r); Object.assign(R, C.fixOpening(R)); LS.set('data', R); schedule(); closeDlg(); render(); loadNavs(); toast('File added.'); } catch (e) { toast(e instanceof SyntaxError ? 'This is not a Bahi file.' : e.message); } } }); f.click(); }
function menu() {
  const go = (t, k, on) => h('button', { type: 'button', onclick: on }, icon(k), t);
  dialog(h('div.stack', {}, h('div.head', {}, h('h2', {}, 'Menu'), btn('Close', closeDlg, '.bare')), h('div.menu-list', {}, go('Add a statement', 'file', () => importView()), go('Appearance', 'look', looks), go('Monthly budget', 'target', budgetSheet), go('Money lent and owed', 'person', people), go('Accounts and balances', 'bank', manage), go('Repeats and categories', 'loop', repeats), go('Reminders', 'bell', reminders), go('Sync', 'cloud', syncDialog), go('Backup and files', 'box', files))));
}
function looks() {
  const cur = R.look || {}, sel = cur.theme || K.BASE.theme, seg = (label, key, opts) => h('div.stack', { style: 'gap:.375rem' }, h('span.soft', {}, label), h('div.seg', {}, opts.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(L[key] === v), onclick: () => { setLook({ [key]: v }); looks(); } }, t))));
  const live1 = (key, conv = x => x) => ({ oninput: e => applyLook({ ...(R.look || {}), [key]: conv(e.target.value) }), onchange: e => { setLook({ [key]: conv(e.target.value) }); looks(); } });
  const color = (label, key) => h('label.opt', {}, h('span', {}, label), h('input', { type: 'color', value: L[key], ...live1(key) })), slide = (label, key, a, b, st) => h('label.f', {}, label, h('input', { type: 'range', min: a, max: b, step: st, value: String(L[key]), ...live1(key, Number) })), check1 = (label, key) => h('label.check', {}, h('span', {}, label), h('input', { type: 'checkbox', checked: !!L[key], onchange: e => { setLook({ [key]: e.target.checked }); looks(); } })), font = (label, key) => h('label.f', {}, label, h('select', { onchange: e => { setLook({ [key]: e.target.value }); looks(); } }, Object.entries(K.FONTNAMES).map(([k, t]) => h('option', { value: k, selected: L[key] === k }, t))));
  const clear = Object.fromEntries(['bg', 'card', 'accent', 'top', 'shape', 'round', 'nums', 'text'].map(k => [k, null])), mine = cur.mine || {}, changed = Object.keys(clear).some(k => cur[k] != null), at = $('#dlg').open && $('#dlg').classList.contains('peek') ? $('#dlg').scrollTop : 0, opened = Object.fromEntries([...document.querySelectorAll('#dlg.peek details')].map(d => [d.dataset.n, d.open]));
  const tile = (id, t) => h('button', { type: 'button', 'aria-pressed': String(sel === id), onclick: () => { setLook({ ...clear, theme: id }); looks(); } }, h('span.swatch', { style: Object.entries(K.vars(K.resolve({ theme: id, mine }))).map(([k, v]) => `${k}:${v}`).join(';') + `;--sel:${K.vars(L)['--act']}` }, h('u', {}, '₹250'), h('s', {}, h('i'), h('i'), h('i'))), t.name);
  const used = [...new Set(txs().filter(x => x.type === 'out').map(x => x.cat))].sort(), part = (n, t, ...k) => h('details', { 'data-n': n, open: opened[n] }, h('summary', {}, t), k);
  dialog(h('div.stack', {}, h('div.head.stick', {}, h('h2', {}, 'Appearance'), btn('Done', closeDlg, '.bare')), h('div.themes', {}, Object.entries({ ...K.THEMES, ...mine }).map(([k, t]) => tile(k, t))),
    part(0, 'Layout', h('div.themes.lay', {}, Object.entries(K.LAYOUTS).map(([k, [t]]) => h('button', { type: 'button', 'aria-pressed': String(L.layout === k), onclick: () => { view = 'home'; pick.all = false; setLook({ layout: k, order: null }); looks(); } }, h('span.wire', { 'data-w': k }, Array.from({ length: { page: 4, tabs: 3, entries: 5, tiles: 6 }[k] }, () => h('i')), k === 'tabs' ? h('u', {}, h('i'), h('i'), h('i'), h('i')) : null), t))), seg('Menu bar', 'nav', [['bottom', 'Bottom'], ['float', 'Floating'], ['top', 'Top']]), seg('Add button', 'add', [['left', 'Left'], ['middle', 'Middle'], ['right', 'Right']]), seg('Balance', 'head', [['big', 'Big'], ['middle', 'Centred'], ['small', 'Compact']]), seg('On a computer', 'wide', [['one', 'One column'], ['two', 'Two columns']]), h('div', {}, h('span.soft', {}, 'Home page order'), h('ul.list.sortable', {}, L.order.filter(k => !(L.layout === 'tabs' && (k === 'chart' || k === 'trends'))).map((k, i, all) => { const move = n => () => { const o = [...L.order], a = o.indexOf(k), b = o.indexOf(all[i + n]); [o[a], o[b]] = [o[b], o[a]]; setLook({ order: o }); looks(); }; return h('li.opt', {}, k === 'month' ? h('span', {}, K.PARTS[k]) : h('label.check', { style: 'flex:1' }, h('input', { type: 'checkbox', checked: !L.off.includes(k), onchange: e => { setLook({ trio: null, off: e.target.checked ? L.off.filter(x => x !== k) : [...new Set([...L.off, k])] }); looks(); } }), h('span', {}, K.PARTS[k])), h('button.arrow', { type: 'button', 'aria-label': `Move ${K.PARTS[k]} up`, disabled: !i, onclick: move(-1) }, icon('up')), h('button.arrow', { type: 'button', 'aria-label': `Move ${K.PARTS[k]} down`, disabled: i === all.length - 1, onclick: move(1) }, icon('down'))); })))),
    part(7, 'Colours', color('Main colour', 'accent'), color('Background', 'bg'), L.shape === 'cards' ? color('Cards', 'card') : null, seg('Top of the page', 'top', [['block', 'Solid'], ['glow', 'Glow'], ['plain', 'Plain']])),
    part(1, 'Shape and spacing', seg('Sections', 'shape', [['cards', 'Cards'], ['lines', 'Lines']]), slide('Corner roundness', 'round', 0, 32, 1), seg('Spacing', 'space', [['tight', 'Tight'], ['normal', 'Normal'], ['roomy', 'Roomy']])),
    part(2, 'Text', h('div.two', {}, font('Numbers and titles', 'nums'), font('Everything else', 'text')), slide('Text size', 'size', 80, 130, 5), check1('Show paise', 'cents')),
    part(3, 'Charts and entries', seg('Categories', 'chart', [['ring', 'Ring'], ['bars', 'Bars'], ['list', 'List']]), seg('Beside each entry', 'marks', [['icons', 'Icons'], ['dots', 'Dots']]), check1('Daily and monthly charts open', 'trends'), check1('One-tap repeat payments', 'quick')),
    part(4, 'Category colours', h('div.chips', {}, [...Object.entries(K.PALETTES).map(([k, p]) => [k, p.name]), ['single', 'One colour']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(L.palette === k), onclick: () => { setLook({ palette: k, cats: {} }); looks(); } }, t))), h('div.colors', {}, used.map(c => h('label.opt', {}, h('span', {}, c), h('input', { type: 'color', value: hue(c), onchange: e => { setLook({ cats: { ...(R.look?.cats || {}), [c]: e.target.value } }); looks(); } }))))),
    part(8, 'App icon', h('div.themes.icons', {}, Object.entries(K.ICONS).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(L.icon === k), onclick: () => { setLook({ icon: k }); looks(); } }, h('img', { src: `icons/${k}-192.png`, alt: '' }), t))), h('p.soft.small', {}, 'Your phone or computer keeps the icon from the day you installed Bahi. To change it there, wait for “Synced”, remove Bahi from the device, open its address in the browser and install it again.')),
    part(5, 'Day and night', check1('Switch when my device goes dark', 'auto'), L.auto ? h('label.f', {}, 'Theme at night', h('select', { onchange: e => { setLook({ night: e.target.value }); looks(); } }, Object.entries(K.THEMES).map(([k, t]) => h('option', { value: k, selected: (cur.night || K.BASE.night) === k }, t.name)))) : null),
    part(6, 'Your own CSS', h('p.soft.small', {}, 'For anything else. If it breaks the page, open Bahi with ?plain at the end of the address.'), h('textarea', { 'aria-label': 'Your own CSS', spellcheck: 'false', value: L.css, onchange: e => { setLook({ css: e.target.value }); } })),
    h('div.acts', {}, changed ? btn('Save as my theme', () => { const o = Object.fromEntries(Object.keys(clear).map(k => [k, L[k]])); dialog(form1('Save as my theme', 'Name', n => { const id = 'my-' + uid(); setLook({ ...clear, theme: id, mine: { ...mine, [id]: { ...o, name: n } } }); looks(); })); }, '.main') : null, changed ? btn('Undo my changes', () => { setLook(clear); looks(); }) : null, mine[sel] ? btn('Delete this theme', () => { const m = { ...mine }; delete m[sel]; setLook({ ...clear, theme: K.BASE.theme, mine: m }); looks(); }) : null), h('p.soft.small', {}, cfg ? 'Saved to your GitHub data, so every device looks the same.' : 'Saved on this device. Connect GitHub to use it everywhere.')), 'peek');
  $('#dlg').scrollTop = at;
}
function budgetSheet() {
  const B = R.budget || {}, inp = v => h('input', { type: 'text', inputmode: 'decimal', value: v ? String(v / 100) : '', placeholder: 'No limit' }), err = h('p.err'), ym = today().slice(0, 7), past = [1, 2, 3].map(n => spent(txs().filter(x => x.d.startsWith(C.addMonths(ym, -n))))).filter(v => v > 0), usualSpend = past.length ? past.reduce((a, b) => a + b, 0) / past.length : 0, all = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Budget for the month', placeholder: '0', value: B.all ? String(B.all / 100) : '' }), cs = cats('out').filter(c => c !== 'Unaccounted').map(c => [c, inp(B.cats?.[c])]);
  dialog(h('form', { onsubmit: e => { e.preventDefault(); const n = v => v.trim() ? C.toPaise(v) : 0, a = n(all.value), m = {}; for (const [c, i] of cs) { const v = n(i.value); if (v == null) return err.textContent = `Use a plain number for ${c}, such as 3000.`; if (v > 0) m[c] = v; } if (a == null) return err.textContent = 'Use a plain number, such as 20000.'; closeDlg(); commit({ budget: { k: 'budget', all: a, cats: m } }); toast(a || Object.keys(m).length ? 'Budget saved' : 'Budget removed'); } },
    h('div.head', {}, h('h2', {}, 'Monthly budget'), btn('Close', closeDlg, '.bare')), h('label.cash', {}, h('span', {}, '₹'), all), usualSpend ? h('p.soft', { style: 'text-align:center' }, `You have spent about ${round(usualSpend)} a month lately.`) : null, h('details', { open: !!Object.keys(B.cats || {}).length }, h('summary', {}, 'Limits for single categories'), h('div.colors', {}, cs.map(([c, i]) => h('label.f', {}, c, i)))), err, h('button.btn.main.wide', {}, 'Save budget')));
}
function people() {
  const l = txs(), P = owed(l), bank = () => usual();
  dialog(h('div.stack', {}, h('div.head', {}, h('h2', {}, 'Money lent and owed'), btn('Back', menu, '.bare')), P.length ? h('ul.list', {}, P.map(([a, v]) => h('li', { style: 'padding:.5rem 0' }, h('div.row', { style: 'min-height:2.75rem' }, mark('var(--inv)', 'person'), h('div.g', {}, h('b', {}, a.name), h('span', {}, v > 0 ? 'owes you' : v < 0 ? 'you owe' : 'All settled')), h('div.amt', {}, v ? money(Math.abs(v)) : '')), h('div.acts', { style: 'padding:.25rem 0 .5rem' }, btn(v < 0 ? 'I paid it back' : 'Got it back', () => edit(null, v < 0 ? { type: 'move', from: bank(), to: a.id, a: -v } : { type: 'move', from: a.id, to: bank(), a: Math.max(0, v) })), btn('Lend more', () => edit(null, { type: 'move', from: bank(), to: a.id })), v === 0 ? btn('Remove', () => { commit({ [a.id]: { ...R[a.id], hid: 1 } }); people(); }) : null)))) : h('p.soft', {}, 'Lending is not spending, so it is kept apart until it comes back. If a payment already here was a loan, open it, tap More, then “I lent this”.'),
    btn('Lend or borrow with someone new', () => dialog(form1('Who is it?', 'Name', n => { const id = uid(); commit({ [id]: { k: 'acc', kind: 'owe', name: n, bal: 0, o: 99 } }); edit(null, { type: 'move', from: bank(), to: id }); })), '.main.wide')));
}
const back = t => h('div.head', {}, h('h2', {}, t), btn('Back', menu, '.bare'));
function manage() { const l = txs(); dialog(h('div.stack', {}, back('Accounts'), h('ul.list', {}, accs().filter(isCash).map(a => h('li', {}, h('button.row', { type: 'button', onclick: () => accDialog(a.id) }, h('div.g', {}, h('b', {}, a.name), h('span', {}, a.kind === 'cash' ? 'Money in hand' : a.sd ? `Statement up to ${dayName(a.sd)}` : 'No bank statement yet')), h('div.amt', {}, money(C.balance(R, a, l))))))), btn('Add account', () => accDialog(null, 'bank')))); }
function repeats() {
  const reps = live(R, 'rec'), mine = ['spend', 'earn'].flatMap(k => (R.pref?.[k] || []).map(c => [k, c]));
  dialog(h('div.stack', {}, back('Repeats and categories'), h('h3', {}, 'Added every month'), reps.length ? h('ul.list', {}, reps.map(r => h('li', {}, h('div.row', {}, h('div.g', {}, h('b', {}, r.tx.type === 'move' ? `${r.tx.n || 'Transfer'} to ${accName(r.tx.to)}` : r.tx.n || r.tx.cat), h('span', {}, `${money(r.tx.a)} on the ${nth(r.day)} from ${accName(r.tx.from || r.tx.to)}`)), btn('Stop', () => { const { id, ...x } = r; commit({ [id]: { ...x, x: 1 } }); repeats(); }))))) : h('p.soft', {}, 'Nothing yet. Open an entry such as rent, tap More and tick “Repeats every month”.'),
    mine.length ? [h('h3', {}, 'Your own categories'), h('div.chips', {}, mine.map(([k, c]) => h('button', { type: 'button', 'aria-label': 'Remove ' + c, onclick: () => { pref({ [k]: R.pref[k].filter(z => z !== c) }); repeats(); } }, c, ' ×')))] : null));
}
function files() { dialog(h('div.stack', {}, back('Backup and files'), btn('Add a data file', pickFile), btn('Download a backup', () => save(`bahi-backup-${today()}.json`, pack(R), 'application/json')), btn('Download as CSV', csv), btn('Erase everything', eraseAll))); }
function eraseAll() {
  dialog(h('div.stack', {}, h('h2', {}, 'Erase everything in Bahi?'), h('p', {}, `This removes all ${plural(txs().length, 'entry', 'entries')}, accounts and investments${cfg ? ' here, in your GitHub data and on your other devices' : ' on this device'}. Your GitHub connection, passphrase and theme stay.`), h('p.soft', {}, 'A backup is downloaded first, in case you want it back.'),
    btn('Download backup and erase', () => { save(`bahi-backup-${today()}.json`, pack(R), 'application/json'); { const t = now(), k = R.look; R = { reset: { k: 'reset', m: t }, ...(k ? { look: { ...k, m: t + 1 } } : {}) }; } navs = {}; LS.set('data', R); LS.del('navs'); month = null; pick = { acc: '', cat: '', day: '', q: '' }; view = 'home'; closeDlg(); render(); schedule(200); toast('Everything is erased.'); }, '.main.wide'), btn('Keep my data', files, '.bare.wide')));
}
function reminders() {
  const here = location.origin + location.pathname.replace(/index\.html$/, '');
  const cal = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('Add Google Pay statement to Bahi') + '&details=' + encodeURIComponent(here + '?statement') + '&recur=' + encodeURIComponent('RRULE:FREQ=MONTHLY;BYMONTHDAY=1') + '&dates=' + (() => { const d = (C.addMonths(today().slice(0, 7), 1) + '-01').replace(/-/g, ''); return `${d}T200000/${d}T201000`; })();
  dialog(h('div.stack', {}, back('Reminders'), h('h3', {}, 'On the 1st of every month'), h('p', {}, ext(cal, 'Add a Google Calendar reminder'), ' to add last month’s Google Pay statement.'), h('h3', {}, 'After each payment (Android)'), h('p', {}, 'The free app MacroDroid can open Bahi when you leave your UPI app.'),
    h('ol.how', {}, h('li', {}, 'In MacroDroid, add a macro.'), h('li', {}, 'Trigger: Application Launched/Closed, then Application Closed. Tick your UPI apps.'), h('li', {}, 'Action: Open Website, with ', h('code', {}, here + '?add')))));
}

// ---------- frame ----------
function dialog(x, cls = '') { const d = $('#dlg'); d.className = cls; d.replaceChildren(x); if (!d.open) d.showModal(); d.scrollTop = 0; }
function closeDlg() { const d = $('#dlg'); if (d.open) d.close(); }
let tt; function toast(t, act, on) { clearTimeout(tt); const x = $('#toast'); x.replaceChildren(h('div', {}, h('span', {}, t), act && h('button', { type: 'button', onclick: () => { x.replaceChildren(); on(); } }, act))); tt = setTimeout(() => x.replaceChildren(), act ? 7000 : 4500); }
const openView = v => go(v);
function go(v) { view = v; pick.all = false; pick.open = undefined; shown = 40; render(); scrollTo(0, 0); }
function render() {
  stale = false; applyLook(); document.body.classList.toggle('shy', shy); const has = accs().length, y = scrollY, typing = document.activeElement?.type === 'search';
  if (L.layout !== 'tabs' && (view === 'entries' || view === 'charts')) view = 'home';
  if (pick.acc && (!R[pick.acc] || R[pick.acc].hid)) pick.acc = '';
  $('#main').replaceChildren(...(has ? view === 'inv' ? investments() : home() : welcome()).filter(Boolean));
const N = L.layout === 'tabs' ? [['home', 'Bahi', 'book'], ['entries', 'Entries', 'list'], ['charts', 'Charts', 'pie'], ['inv', 'Invested', 'inv']] : [['home', 'Bahi', 'book'], ['inv', 'Investments', 'inv']], tabsE = N.map(([k, t, ic]) => h('button', { type: 'button', 'aria-current': view === k ? 'page' : null, onclick: () => go(k) }, icon(ic), h('span', {}, t)));
  if (L.add === 'middle' && L.nav !== 'top') tabsE.splice(N.length / 2, 0, h('i.gap')); $('#nav').replaceChildren(...(has ? tabsE : []));
  $('#main').classList.toggle('pair', has && view === 'home' && L.wide === 'two' && !!$('#main .col'));
  $('#fab').hidden = !has; $('#nav').hidden = !has; scrollTo(0, y); if (typing) $('#main input[type=search]')?.focus();
}
async function start() {
  const rn = { ...C.renamed(R), ...C.fixOpening(R) }; if (Object.keys(rn).length) commit(rn, true);
  nightNow.addEventListener('change', () => { if (R.look?.auto) render(); }); render(); runRepeats(); loadNavs(); const q = new URLSearchParams(location.search); if (location.search) history.replaceState(null, '', location.pathname);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!cfg) { const o = await locked(); if (o) unlockDialog(o); } else syncNow();
  if (!accs().length) return;
  if (q.has('add')) { const p = q.get('add') && C.parseEntry(q.get('add'), { accs: accs(), R, today: today(), from: usual() }); edit(null, p || undefined); }
  if (q.has('statement')) { let f; try { const c = await caches.open('ledger-shared'), r = await c.match('file'); if (r) { f = new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'statement')); await c.delete('file'); } } catch {} importView(null, f); }
}
$('#fab').addEventListener('click', () => view === 'inv' ? invest() : edit());
$('#dlg').addEventListener('click', e => { if (e.target === $('#dlg') && !$('#dlg form')) closeDlg(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (cfg && timer) syncNow(); } else { runRepeats(); loadNavs(); syncNow(); } });
$('#dlg').addEventListener('close', () => setTimeout(refresh));
addEventListener('online', () => syncNow());
start();
