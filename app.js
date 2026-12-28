import * as C from './core.js';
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
let view = 'home', month = today().slice(0, 7), span = 'month', filt = { q: '', acc: '', cat: '', ym: '' }, shown = 60;
const accs = () => live(R, 'acc').filter(a => !a.hid).sort((a, b) => (a.o || 0) - (b.o || 0));
const txs = () => live(R, 'tx');
const accName = id => R[id]?.name || 'Unknown account';
const usual = () => { const l = accs().filter(a => a.kind !== 'inv'); return l.find(a => a.id === R.pref?.acc)?.id || l[0]?.id; };
const cats = type => [...(type === 'in' ? C.EARN : C.SPEND), ...(R.pref?.[type === 'in' ? 'earn' : 'spend'] || [])];
function commit(ch, quiet) { const t = now(); for (const [id, x] of Object.entries(ch)) R[id] = { ...x, m: t }; LS.set('data', R); schedule(); if (!quiet) render(); }
const before = ids => Object.fromEntries(ids.map(id => [id, R[id] ? { ...R[id] } : { k: 'tx', x: 1 }]));
const pref = p => commit({ pref: { ...(R.pref || { k: 'pref' }), ...p } }, true);
const MANY = /mutual fund|iccl|clearing corp|bse star/i; // one name, many different funds
function learn(x) { // remember the choice for this name, so the next one files itself
  const names = [...new Set([x.p, x.n].filter(n => C.key(n)))], out = {};
  if (x.p && MANY.test(x.p)) return out;
  for (const n of names) out[C.ruleId(n, x.type === 'move' ? 'out' : x.type)] = x.type === 'move' ? { k: 'rule', to: x.to } : { k: 'rule', cat: x.cat, ...(n === x.p && x.n && x.n !== x.p ? { name: x.n } : {}) };
  return out;
}

// ---------- header with the entry line ----------
let picks = {};
function drawCover() {
  const input = h('input', { type: 'text', id: 'entry', placeholder: '250 lunch', 'aria-label': 'Add a payment, for example 250 lunch', autocomplete: 'off', enterkeyhint: 'done', oninput: () => { picks = {}; preview(); } });
  const pv = h('div.preview', { 'aria-live': 'polite' });
  const parsed = () => C.splitEntries(input.value).map((t, i) => { const p = C.parseEntry(t, { accs: accs(), R, today: today(), from: usual() }); return p && { ...p, ...(picks[i] || {}) }; });
  function preview() {
    const l = parsed(); pv.replaceChildren(...(l.length ? l.map((p, i) => !p ? h('div', {}, 'Add an amount, like 250 lunch') : h('div', {}, h('b', {}, money(p.a)), p.type === 'move' ? `${accName(p.from)} to ${accName(p.to)}` : [p.type === 'in' ? 'received' : '', p.n, pickCat(p, i), pickAcc(p, i)], p.d !== today() && dayName(p.d)))
      : [h('div.quick', {}, frequent().map(q => h('button', { type: 'button', onclick: () => add([{ ...q, d: today() }]) }, `${q.n} ${money(q.a)}`)))]));
  }
  const sel = (label, opts, val, on) => h('select', { 'aria-label': label, onchange: e => on(e.target.value) }, opts.map(([v, t]) => h('option', { value: v, selected: v === val }, t)));
  const pickCat = (p, i) => sel('Category', cats(p.type).map(c => [c, c]), p.cat, v => { picks[i] = { ...picks[i], cat: v }; preview(); });
  const pickAcc = (p, i) => { const f = p.type === 'in' ? 'to' : 'from'; return sel('Account', accs().filter(a => a.kind !== 'inv').map(a => [a.id, a.name]), p[f], v => { picks[i] = { ...picks[i], [f]: v }; preview(); }); };
  const form = h('form.entry', { onsubmit: e => { e.preventDefault(); const l = parsed(); if (!l.length || l.some(p => !p)) { input.focus(); return preview(); } input.value = ''; picks = {}; add(l); } }, input, h('button', {}, 'Add'));
  const S = { local: 'Not synced', busy: 'Syncing', ok: 'Synced', offline: 'Offline', error: 'Sync problem' };
  $('#cover').replaceChildren(h('div.wrap', {}, h('div.top', {}, h('h1', {}, 'Bahi'), h('button', { type: 'button', id: 'sync', onclick: syncDialog }, S[sync.state]), h('button', { type: 'button', onclick: settings }, 'Settings')), accs().length ? [form, pv] : null));
  if (accs().length) preview();
}
function add(list) {
  const ch = {}; list.forEach(p => { const id = uid(), { id: _, ...x } = p; ch[id] = { ...x, k: 'tx', c: now() }; const rid = C.ruleId(p.n, p.type); if (p.n && p.type !== 'move' && R[rid]?.cat !== p.cat && (p.cat !== 'Other' || R[rid])) ch[rid] = { k: 'rule', cat: p.cat }; });
  const old = before(Object.keys(ch).filter(id => ch[id].k === 'tx')); commit(ch);
  toast(list.length > 1 ? `Added ${list.length} entries` : `Added ${money(list[0].a)}${list[0].n ? ' ' + list[0].n : ''}`, 'Undo', () => commit(old));
}
function frequent() { // what you usually pay for, nearest to this time of day first
  const hr = new Date().getHours(), from = C.addDays(today(), -60), m = {};
  for (const x of txs()) if (x.type === 'out' && !x.gap && !x.rec && x.n && x.d > from) { const k = C.key(x.n) + x.a, q = m[k] ||= { type: 'out', n: x.n, a: x.a, cat: x.cat, from: x.from, w: 0, c: 0 }; q.c++; const t = (x.b || []).some(b => b[0] === 'b') && !(x.b || []).some(b => b[0] === 'g') ? 12 : Math.abs(new Date(x.c).getHours() - hr); q.w += t < 3 ? 3 : 1; }
  return Object.values(m).filter(q => q.c > 1).sort((a, b) => b.w - a.w).slice(0, 8).map(({ w, c, ...q }) => q);
}

// ---------- shared pieces ----------
function txRow(x) {
  const where = x.type === 'move' ? `${accName(x.from)} to ${accName(x.to)}` : `${x.cat}, ${accName(x.type === 'in' ? x.to : x.from)}`;
  return h('li', {}, h('button.row', { type: 'button', onclick: () => edit(x.id) }, h('div.g', {}, h('b', {}, x.n || (x.type === 'move' ? 'Moved' : x.cat)), h('span', {}, where)), h('div.amt' + (x.type === 'in' ? '.in' : x.type === 'move' ? '.soft' : ''), {}, (x.type === 'in' ? '+' : '') + money(x.a))));
}
const spentIn = (l, p) => l.filter(x => x.type === 'out' && x.d.startsWith(p));
const sum = l => l.reduce((t, x) => t + x.a, 0);
function byCat(l) { const m = {}; for (const x of l) m[x.cat] = (m[x.cat] || 0) + x.a; return Object.entries(m).sort((a, b) => b[1] - a[1]); }
const prices = () => Object.fromEntries(accs().filter(a => a.code).map(a => [a.id, navs[a.code]?.list]));
function worth(a, l, P) { return a.kind === 'inv' ? C.holding(R, a, l, P[a.id]).value : C.balance(R, a, l); }

// ---------- pages ----------
function home() {
  const l = txs(), ym = today().slice(0, 7), prev = C.addMonths(ym, -1), day = today().slice(8), me = spentIn(l, ym), then = sum(spentIn(l, prev).filter(x => x.d.slice(8) <= day)), tot = sum(me), out = [];
  const sort = l.filter(x => x.s), notes = [];
  if (sort.length) notes.push(h('div.note', {}, h('p', {}, `${plural(sort.length, 'payment')} from your statement ${sort.length === 1 ? 'needs' : 'need'} a category.`), btn('Sort them', sortView, '.main')));
  const banks = accs().filter(a => a.kind === 'bank'), ended = C.addDays(ym + '-01', -1), gd = R.pref?.gd, old = banks.filter(a => !a.sd || C.dayGap(a.sd, today()) >= 35);
  if (banks.length && (!gd || gd < ended)) notes.push(h('div.note', {}, h('p', {}, gd ? `${monthName(C.addDays(gd, 1).slice(0, 7))} from Google Pay is not added yet.` : 'Add your Google Pay statement. It fills in the payments from all your banks at once.'), btn('Add statement', () => importView())));
  if (old.length) notes.push(h('div.note', {}, h('p', {}, `Google Pay leaves out your stipend, interest, cash and automatic payments. Add a bank statement for ${old.map(a => a.name).join(', ').replace(/, ([^,]*)$/, ' and $1')} to get those.`), btn('Add statement', () => importView())));
  if (notes.length) out.push(h('section.full', {}, h('h2', {}, 'Catch up'), notes));
  const diff = tot - then, c = byCat(me).slice(0, 5), top = c[0]?.[1] || 1;
  out.push(h('section', {}, h('h2', {}, 'Spent in ' + MN[+ym.slice(5) - 1]), h('p.big', {}, money(tot)), h('p.soft', {}, then ? diff === 0 ? 'The same as by this day last month.' : `${money(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than by this day last month.` : 'Nothing recorded by this day last month.'),
    c.length ? h('div.bars', { style: 'margin-top:1rem' }, c.map(([k, v]) => bar(k, v, top, null, ym))) : null, c.length ? btn('See all charts', () => go('charts'), '.bare') : null));
  const rec = l.sort((a, b) => b.d.localeCompare(a.d) || (b.c || 0) - (a.c || 0)).slice(0, 7);
  out.push(h('section', {}, h('h2', {}, 'Latest'), rec.length ? h('ul.list', {}, rec.map(txRow)) : h('p.soft', {}, 'Type a payment in the red bar above, like 250 lunch. Or add a bank statement and let it fill in the past.'), rec.length > 6 ? btn('See all entries', () => { filt = { q: '', acc: '', cat: '', ym: '' }; go('entries'); }, '.bare') : null));
  return out;
}
function bar(name, v, max, prev, per) {
  const tip = `${name}: ${money(v)}` + (prev != null ? `, before: ${money(prev)}` : '');
  return h('button.cat', { type: 'button', title: tip, 'aria-label': tip + '. Show entries', onclick: () => { filt = { q: '', acc: '', cat: name, ym: per }; go('entries'); } }, h('span', {}, name), h('b', {}, money(v)), h('div.track', {}, h('i', { style: `width:${v / max * 100}%` }), prev ? h('u', { style: `left:${Math.min(100, prev / max * 100)}%` }) : null));
}
function charts() {
  const l = txs(), yr = span === 'year', per = yr ? month.slice(0, 4) : month, old = yr ? String(per - 1) : C.addMonths(month, -1), cur = spentIn(l, per), pre = Object.fromEntries(byCat(spentIn(l, old))), c = byCat(cur), max = Math.max(1, ...c.map(x => x[1]), ...Object.values(pre)), got = sum(l.filter(x => x.type === 'in' && x.d.startsWith(per)));
  const inv = sum(l.filter(x => x.type === 'move' && R[x.to]?.kind === 'inv' && x.d.startsWith(per))), end = yr ? per >= today().slice(0, 4) : month >= today().slice(0, 7);
  const step = n => { month = yr ? `${+per + n}-${month.slice(5)}` : C.addMonths(month, n); render(); };
  const last = yr ? per + '-12' : month > C.addMonths(today().slice(0, 7), -6) ? today().slice(0, 7) : C.addMonths(month, 5), ms = Array.from({ length: 12 }, (_, i) => C.addMonths(last, i - 11)), vals = ms.map(m => sum(spentIn(l, m))), top = Math.max(1, ...vals);
  const short = p => p >= 1e7 ? (p / 1e7).toFixed(1).replace('.0', '') + 'L' : p >= 1e5 ? (p / 1e5).toFixed(p < 1e6 ? 1 : 0).replace('.0', '') + 'k' : Math.round(p / 100);
  return [h('div.head', {}, h('div.step', {}, h('button', { type: 'button', 'aria-label': 'Earlier', onclick: () => step(-1) }, '‹'), h('b', {}, yr ? per : monthName(month)), h('button', { type: 'button', 'aria-label': 'Later', disabled: end, onclick: () => step(1) }, '›')),
    h('div.seg', {}, ['month', 'year'].map(s => h('button', { type: 'button', 'aria-pressed': String(span === s), onclick: () => { span = s; render(); } }, s === 'month' ? 'Month' : 'Year')))),
  h('section', {}, h('h2', {}, 'Where it went'), h('p.big', {}, money(sum(cur))), h('p.soft', { style: 'margin-bottom:1rem' }, `${money(got)} received. ${money(inv)} put into investments.`),
    c.length ? [h('div.bars', {}, c.map(([k, v]) => bar(k, v, max, pre[k] || null, per))), Object.keys(pre).length ? h('div.key', {}, h('span', {}, h('i'), yr ? per : monthName(month)), h('span', {}, h('u'), yr ? old : monthName(old))) : null] : h('p.soft', {}, 'No spending recorded for this period.')),
  h('section', {}, h('h2', {}, 'Month by month'), h('div.cols', { role: 'group', 'aria-label': 'Spending in each month' }, ms.map((m, i) => h('button', { type: 'button', title: `${monthName(m)}: ${money(vals[i])}`, 'aria-label': `${monthName(m)}: ${money(vals[i])}`, 'aria-pressed': String(!yr && m === month), onclick: () => { month = m; span = 'month'; render(); } }, vals[i] ? short(vals[i]) : '', h('i', { style: `height:${vals[i] / top * 84}%` })))), h('div.labs', { 'aria-hidden': 'true' }, ms.map(m => h('span', {}, monthName(m, 1)))))];
}
function entries() {
  const box = h('div'), draw = () => {
    const q = filt.q.toLowerCase(), l = txs().filter(x => (!q || `${x.n} ${x.p || ''} ${x.cat || ''} ${x.a / 100}`.toLowerCase().includes(q)) && (!filt.acc || x.from === filt.acc || x.to === filt.acc) && (!filt.cat || (filt.cat === '~move' ? x.type === 'move' : x.cat === filt.cat)) && (!filt.ym || x.d.startsWith(filt.ym))).sort((a, b) => b.d.localeCompare(a.d) || (b.c || 0) - (a.c || 0));
    const out = [h('p.soft', { style: 'margin-top:.75rem' }, `${plural(l.length, 'entry', 'entries')}. Spent ${money(sum(l.filter(x => x.type === 'out')))}, received ${money(sum(l.filter(x => x.type === 'in')))}.`)]; let d, ul;
    for (const x of l.slice(0, shown)) { if (x.d !== d) { d = x.d; const s = sum(l.filter(y => y.d === d && y.type === 'out')); out.push(h('div.day', {}, h('span', {}, dayName(d)), h('span', {}, s ? money(s) : '')), ul = h('ul.list')); } ul.append(txRow(x)); }
    if (l.length > shown) out.push(btn('Show more', () => { shown += 100; draw(); })); box.replaceChildren(...out);
  };
  const sel = (k, label, opts) => h('select', { 'aria-label': label, onchange: e => { filt[k] = e.target.value; shown = 60; draw(); } }, h('option', { value: '' }, label), opts.map(([v, t]) => h('option', { value: v, selected: filt[k] === v }, t)));
  const yms = [...new Set(txs().map(x => x.d.slice(0, 7)))].sort().reverse(); if (filt.ym && !yms.includes(filt.ym)) yms.unshift(filt.ym);
  draw();
  return [h('section', {}, h('div.filters', {}, h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search entries', value: filt.q, oninput: e => { filt.q = e.target.value; draw(); } }), sel('ym', 'All months', yms.map(m => [m, m.length === 4 ? m : monthName(m)])), sel('cat', 'All categories', [...cats('out'), ...cats('in')].map(c => [c, c]).concat([['~move', 'Moved between accounts']])), sel('acc', 'All accounts', accs().map(a => [a.id, a.name]))), box)];
}
function accounts() {
  const l = txs(), P = prices(), all = accs(), bank = all.filter(a => a.kind !== 'inv'), inv = all.filter(a => a.kind === 'inv'), H = inv.map(a => [a, C.holding(R, a, l, P[a.id])]), a1 = bank.reduce((t, a) => t + worth(a, l, P), 0), a2 = H.reduce((t, [, x]) => t + x.value, 0), put = H.reduce((t, [, x]) => t + x.put, 0);
  const gain = (v, p) => p ? `${v >= p ? 'up' : 'down'} ${money(Math.abs(v - p))} (${(Math.abs(v - p) / p * 100).toFixed(1)}%)` : '';
  return [h('section', {}, h('h2', {}, 'Everything you have'), h('p.big', {}, money(a1 + a2))),
    h('section', {}, h('div.head', {}, h('h2', {}, 'Bank and cash'), h('div.acts', {}, btn('Move money', () => edit(null, { type: 'move', from: usual(), to: bank.find(a => a.id !== usual())?.id })), btn('Add account', () => accDialog(null, 'bank')))),
      h('ul.list', {}, bank.map(a => h('li', {}, h('button.row', { type: 'button', onclick: () => accDialog(a.id) }, h('div.g', {}, h('b', {}, a.name), h('span', {}, a.kind === 'cash' ? 'Money in hand' : a.sd ? `Statement added up to ${dayName(a.sd)}` : 'No statement added yet')), h('div.amt', {}, money(worth(a, l, P)))))))),
    h('section', {}, h('div.head', {}, h('h2', {}, 'Investments'), btn('Add investment', () => accDialog(null, 'inv'))),
      inv.length ? [h('p', { style: 'margin-bottom:.5rem' }, `Worth ${money(a2)}. You put in ${money(put)}. ${put ? 'It is ' + gain(a2, put) + '.' : ''}`), h('ul.list', {}, H.map(([a, x]) => h('li', {}, h('button.row', { type: 'button', onclick: () => accDialog(a.id) }, h('div.g', {}, h('b', {}, a.name), h('span', {}, `Put in ${money(x.put)}, ${a.code ? P[a.id]?.length ? 'price of ' + dayName(x.on) : 'waiting for the price' : 'value set ' + dayName(a.bd)}`)), h('div.amt', {}, money(x.value), h('small', {}, gain(x.value, x.put)))))))]
        : h('p.soft', {}, 'Add a mutual fund and its value updates by itself every day. For anything else, such as a fixed deposit or gold, you set the value when you like.'))];
}
function welcome() {
  const on = new Set(['Cash']), box = h('div.stack'), vals = {};
  const draw = () => box.replaceChildren(...[...on].map(n => h('label.f', {}, `${n} balance right now`, h('input', { type: 'text', inputmode: 'decimal', placeholder: 'You can leave this empty', value: vals[n] || '', oninput: e => { vals[n] = e.target.value; } }))));
  const chips = h('div.chips'), pool = ['SBI', 'Canara', 'Federal', 'HDFC', 'ICICI', 'Axis', 'Kotak', 'Union', 'Cash'];
  const dc = () => chips.replaceChildren(...pool.map(n => h('button', { type: 'button', 'aria-pressed': String(on.has(n)), onclick: () => { on.has(n) ? on.delete(n) : on.add(n); dc(); draw(); } }, n)), h('button', { type: 'button', onclick: () => dialog(form1('Another bank', 'Name', v => { pool.splice(-1, 0, v); on.add(v); dc(); draw(); })) }, 'Another bank')); dc(); draw();
  return [h('section', {}, h('h2', {}, 'Which accounts do you use?'), chips), h('section', {}, box, h('div.acts', { style: 'margin-top:1rem' }, btn('Start', () => {
    const ch = {}; let o = 0; for (const n of pool.filter(n => on.has(n))) ch[uid() + o] = { k: 'acc', name: n, kind: n === 'Cash' ? 'cash' : 'bank', bal: C.toPaise(vals[n]) || 0, ...(n === 'Cash' || C.toPaise(vals[n]) != null ? { bd: today(), bt: now() } : {}), o: o++ };
    if (!o) return toast('Pick at least one account.'); commit(ch); }, '.main'), btn('I already use Bahi', syncDialog), btn('Add a file', settings)))];
}
const form1 = (title, label, ok, val = '') => { const i = h('input', { type: 'text', required: true, value: val }); return h('form', { onsubmit: e => { e.preventDefault(); if (i.value.trim()) { closeDlg(); ok(i.value.trim()); } } }, h('h2', {}, title), h('label.f', {}, label, i), h('div.acts', {}, h('button.btn.main', {}, 'Save'), btn('Cancel', closeDlg))); };

// ---------- sorting unknown payees ----------
function sortView() {
  const g = {}; for (const x of txs()) if (x.s) (g[x.type + C.key(x.p || x.n) + (MANY.test(x.p) ? x.id : '')] ||= []).push(x);
  const L = Object.values(g).sort((a, b) => b.length - a.length || sum(b) - sum(a)); if (!L.length) { closeDlg(); return toast('Everything is sorted.'); }
  const used = type => { const m = Object.fromEntries(byCat(txs().filter(x => x.type === type && !x.s).map(x => ({ ...x, a: 1 })))); return cats(type).filter(c => c !== 'Unaccounted').sort((a, b) => (m[b] || 0) - (m[a] || 0)); };
  const U = { out: used('out'), in: used('in') };
  const file = (xs, p) => { const ch = {}; for (const { id, ...x } of xs) { const y = { ...R[id], ...p(x) }; delete y.s; if (y.type === 'move') delete y.cat; ch[id] = y; const j = C.absorb({ ...R, ...ch }, id, y); if (j) { ch[id] = { ...y, b: [...(y.b || []), ...R[j].b] }; ch[j] = { ...R[j], x: 1 }; } } Object.assign(ch, learn({ ...xs[0], ...ch[xs[0].id] })); commit(ch); sortView(); };
  dialog(h('div.stack', {}, h('div.head', {}, h('h2', {}, `${plural(L.length, 'name')} to sort`), btn('Close', closeDlg)), h('p.soft', {}, 'Choose once for each name. Future payments to it are filed the same way.'), h('ul.list.sorts', {}, L.slice(0, 40).map(xs => {
    const t = xs[0].type; return h('li', {}, h('div.row', {}, h('div.g', {}, h('b', {}, xs[0].n), h('span', {}, `${xs.length > 1 ? xs.length + ' payments, latest ' : ''}${dayName(xs.map(x => x.d).sort().at(-1))}${xs.length < 2 ? ', ' + accName(t === 'in' ? xs[0].to : xs[0].from) : ''}`)), h('div.amt' + (t === 'in' ? '.in' : ''), {}, (t === 'in' ? '+' : '') + money(sum(xs)))),
      h('div.chips', {}, U[t].slice(0, 6).map(c => h('button', { type: 'button', onclick: () => file(xs, () => ({ cat: c })) }, c)), h('select', { 'aria-label': 'More choices', onchange: e => { const v = e.target.value; if (v[0] === '>') file(xs, x => ({ type: 'move', from: t === 'in' ? v.slice(1) : x.from, to: t === 'in' ? x.to : v.slice(1) })); else if (v) file(xs, () => ({ cat: v })); } }, h('option', { value: '' }, 'More'), U[t].slice(6).map(c => h('option', { value: c }, c)), accs().filter(a => a.id !== (t === 'in' ? xs[0].to : xs[0].from)).map(a => h('option', { value: '>' + a.id }, `${t === 'in' ? 'Moved from' : 'Moved to'} my ${a.name}`))))); }))));
}

// ---------- editing one entry ----------
function edit(id, seed) {
  const x = id ? { ...R[id] } : { k: 'tx', a: 0, d: today(), n: '', type: 'out', cat: 'Other', from: usual(), ...seed }, rec = x.rec && R[x.rec] && !R[x.rec].x ? x.rec : null; let type = x.type;
  const amt = h('input', { type: 'text', inputmode: 'decimal', required: true, value: x.a ? String(x.a / 100) : '' }), n = h('input', { type: 'text', value: x.n || '' }), d = h('input', { type: 'date', required: true, value: x.d }), rep = h('input', { type: 'checkbox', checked: !!rec }), rest = h('div.stack'), err = h('p.err');
  const opts = (l, v) => l.map(([k, t]) => h('option', { value: k, selected: k === v }, t)); let cat, from, to;
  const draw = () => {
    const A = accs().map(a => [a.id, a.name]), B = accs().filter(a => a.kind !== 'inv').map(a => [a.id, a.name]);
    cat = h('select', { onchange: () => { if (cat.value !== '+') return; cat.value = cats(type)[0]; newCat(type, c => { cat.append(h('option', { value: c }, c)); cat.value = c; }); } }, opts([...new Set([...cats(type), x.cat].filter(c => c && (type === 'in') === (C.EARN.includes(c) || (R.pref?.earn || []).includes(c)) || cats(type).includes(c)))].map(c => [c, c]), x.cat || cats(type)[0]), h('option', { value: '+' }, 'New category')); if (!cat.value) cat.selectedIndex = 0;
    from = h('select', {}, opts(type === 'move' ? A : B, x.from || usual())); to = h('select', {}, opts(type === 'move' ? A : B, x.to || (type === 'move' ? A.find(a => a[0] !== from.value)?.[0] : usual())));
    seg.replaceChildren(...[['out', 'Spent'], ['in', 'Received'], ['move', 'Moved']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(type === k), onclick: () => { type = k; draw(); } }, t)));
    rest.replaceChildren(...(type === 'move' ? [h('div.two', {}, h('label.f', {}, 'From', from), h('label.f', {}, 'To', to))] : [h('div.two', {}, h('label.f', {}, 'Category', cat), h('label.f', {}, type === 'in' ? 'Into' : 'Paid from', type === 'in' ? to : from))]), newBox);
  };
  const newBox = h('div'), newCat = (t, ok) => { const i = h('input', { type: 'text', placeholder: 'Category name', 'aria-label': 'New category name' }); newBox.replaceChildren(h('div.acts', {}, i, btn('Add category', () => { const c = i.value.trim(); if (!c || cats(t).includes(c)) return; pref({ [t === 'in' ? 'earn' : 'spend']: [...(R.pref?.[t === 'in' ? 'earn' : 'spend'] || []), c] }); ok(c); newBox.replaceChildren(); }))); i.focus(); };
  const seg = h('div.seg', { style: 'justify-self:start' }); draw();
  dialog(h('form', { onsubmit: e => {
    e.preventDefault(); const a = Math.abs(C.toPaise(amt.value) || 0); if (!a) return err.textContent = 'Enter an amount, such as 250.';
    if (type === 'move' && from.value === to.value) return err.textContent = 'Choose two different accounts.';
    const y = { ...x, type, a, d: d.value, n: n.value.trim() }; delete y.cat; delete y.from; delete y.to; delete y.s; if (type !== 'in') y.from = from.value; if (type !== 'out') y.to = to.value; if (type !== 'move') y.cat = cat.value; if (!id) y.c = now();
    const nid = id || uid(), ch = { [nid]: y }, j = C.absorb(R, nid, y); if (j) { y.b = [...(y.b || []), ...R[j].b]; ch[j] = { ...R[j], x: 1 }; }
    if (!id || x.cat !== y.cat || x.n !== y.n || x.type !== y.type || x.to !== y.to) Object.assign(ch, y.n || y.p ? learn(y) : {});
    // The same new name and category also go to other unsorted payments to this payee.
    if (y.p) for (const o of txs()) if (o.id !== nid && o.s && C.key(o.p) === C.key(y.p) && o.type === y.type) { const { id: oid, s, ...z } = o; ch[oid] = { ...z, cat: y.cat, n: y.n }; }
    if (rep.checked) { const rid = rec || uid() + 'r', { type: t, a: a1, n: n1, cat: c1, from: f1, to: t1 } = y; y.rec = rid; ch[rid] = { k: 'rec', day: +y.d.slice(8), start: rec ? R[rec].start : C.addMonths(y.d.slice(0, 7), 1), tx: JSON.parse(JSON.stringify({ type: t, a: a1, n: n1, cat: c1, from: f1, to: t1 })) }; } else if (rec) { ch[rec] = { ...R[rec], x: 1 }; delete y.rec; }
    closeDlg(); commit(ch); toast(id ? 'Saved' : 'Added'); if (rep.checked && !rec) runRepeats();
  } }, h('h2', {}, id ? 'Edit entry' : 'New entry'), seg, h('div.two', {}, h('label.f', {}, 'Amount', amt), h('label.f', {}, 'Date', d)), h('label.f', {}, 'Name', n), rest, h('label.check', {}, rep, h('span', {}, 'Repeats every month. It is added for you on this date.')), (x.b || []).length ? h('p.soft.small', {}, ((x.b || []).some(b => b[0] === 'b') ? 'Confirmed by your bank statement' : 'From your Google Pay statement') + (x.p && x.p !== x.n ? ` as “${x.p}”.` : '.')) : null, err,
    h('div.acts', {}, h('button.btn.main', {}, 'Save'), btn('Cancel', closeDlg), id && btn('Delete', () => { const old = before([id]); closeDlg(); commit({ [id]: { ...R[id], x: 1 } }); toast('Deleted', 'Undo', () => commit(old)); }, '.push'))));
}
function runRepeats() { const n = C.dueRepeats(R, today(), now()); if (Object.keys(n).length) commit(n); }

// ---------- accounts and investments ----------
function accDialog(id, kind) {
  const a = id ? R[id] : { k: 'acc', kind, name: '' }, l = txs(), err = h('p.err'), name = h('input', { type: 'text', required: true, value: a.name }), t = today(), num = v => { const p = C.toPaise(v); return p == null ? null : p; };
  const hide = id && btn('Remove', () => { const old = { [id]: { ...R[id] } }; closeDlg(); commit({ [id]: { ...R[id], hid: 1 } }); toast(a.name + ' removed. Its past entries stay.', 'Undo', () => commit(old)); }, '.push');
  if (a.kind === 'inv') {
    const cur = id ? C.holding(R, { id, ...a }, l, navs[a.code]?.list) : { put: 0, value: 0, units: 0 }; let code = a.code || null, fund = a.fund || '';
    const put = h('input', { type: 'text', inputmode: 'decimal', value: id ? cur.put / 100 : '' }), val = h('input', { type: 'text', inputmode: 'decimal', value: id ? cur.value / 100 : '' }), units = h('input', { type: 'text', inputmode: 'decimal', value: cur.units ? String(+cur.units.toFixed(4)) : '' }), box = h('div.stack'), hits = h('ul.list');
    const find = h('input', { type: 'search', placeholder: 'Fund name, for example parag parikh flexi direct growth', 'aria-label': 'Find your fund' }); let tm;
    find.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => { if (find.value.trim().length < 3) return; hits.replaceChildren(h('li.soft', {}, 'Searching')); try { const r = await (await fetch('https://api.mfapi.in/mf/search?q=' + encodeURIComponent(find.value.trim()))).json(); hits.replaceChildren(...(r.length ? r.slice(0, 12).map(f => h('li', {}, h('button.row', { type: 'button', onclick: () => { code = f.schemeCode; fund = f.schemeName; if (!name.value) name.value = fund.split(/\s+-|\(/)[0].replace(/\s+fund$/i, ''); draw(); } }, f.schemeName))) : [h('li.soft', {}, 'No fund found. Try fewer words.')])); } catch { hits.replaceChildren(h('li', {}, 'The fund price service could not be reached. Check your connection, or set the value by hand.')); } }, 450); };
    const draw = () => box.replaceChildren(...(code ? [h('p', {}, fund), h('label.f', {}, 'Units you hold now (shown in your fund app)', units), btn('Set the value by hand instead', () => { code = null; draw(); }, '.bare')] : [h('label.f', {}, 'Worth now', val), h('label.f', {}, 'If it is a mutual fund, find it here and the value updates by itself', find), hits])); draw();
    return dialog(h('form', { onsubmit: e => { e.preventDefault(); const p = num(put.value || '0'), v = num(val.value || '0'), u = parseFloat(String(units.value).replace(/,/g, '')) || 0; if (p == null || v == null) return err.textContent = 'Use plain numbers, such as 25000.';
      commit({ [id || uid()]: { ...a, name: name.value.trim(), put: p, bal: code ? p : v, bd: t, bt: now(), code, fund, units: code ? u : 0, o: a.o ?? accs().length } }); closeDlg(); loadNavs(); } }, h('h2', {}, id ? a.name : 'Add an investment'), h('label.f', {}, 'Name', name), h('label.f', {}, 'Total you have put in so far', put), box, h('p.soft.small', {}, `After this, type “5000 to ${(a.name || name.value || 'fund').split(' ')[0].toLowerCase()}” when you invest more. It is counted as money moved, not spent.`), err, h('div.acts', {}, h('button.btn.main', {}, 'Save'), btn('Cancel', closeDlg), hide)));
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
  if (ch) { LS.set('navs', navs); if (view === 'accounts' && !$('#dlg').open) render(); }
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
      res.replaceChildren(...[h('p', {}, `${plural(g.rows.length, 'payment')} from ${dayName(g.from)} to ${dayName(g.to)}. Sent ${money(g.sent)}, received ${money(g.got)}.`),
        h('ul', { style: 'padding-left:1.25rem' }, k.fresh ? h('li', {}, `${k.fresh} new`) : null, k.matched ? h('li', {}, `${k.matched} matched with what you had already recorded`) : null, k.moves ? h('li', {}, `${plural(k.moves, 'move')} between your own accounts`) : null, k.known ? h('li', {}, `${k.known} already here from an earlier statement`) : null, k.sort ? h('li', {}, `${k.sort} will need a category`) : null),
        g.agrees ? h('p.in', {}, 'The totals agree with Google Pay’s own totals.') : h('p.err', {}, `The totals do not agree with Google Pay’s own totals${g.unread ? `, and ${plural(g.unread, 'payment')} could not be read` : ''}. Something may be missing.`),
        h('div.acts', {}, btn(n ? `Add ${plural(n, 'payment')}` : 'Done', () => { const P = R.pref || { k: 'pref' }; commit({ ...p.N, pref: { ...P, gp: { ...P.gp, ...map }, gd: P.gd > g.to ? P.gd : g.to } }); closeDlg(); done(p, null); }, '.main'), btn('Cancel', closeDlg))].filter(Boolean));
    };
    body.replaceChildren(...labels.map(l => h('label.f', {}, l, h('select', { onchange: e => { map[l] = e.target.value; draw(); } }, h('option', { value: '' }, 'Choose the account'), accs().filter(a => a.kind !== 'inv').map(a => h('option', { value: a.id, selected: map[l] === a.id }, a.name))))), res); draw();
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
  if (p.missing.length) { const l = p.missing.map(id => ({ id, ...R[id] })); return dialog(h('div.stack', {}, h('h2', {}, `${plural(l.length, 'entry', 'entries')} not on the ${acc ? accName(acc) : 'Google Pay'} statement`), h('p.soft', {}, acc ? 'You typed these, but the bank does not show them. The amount may differ, or you paid from another account. Tap one to fix it.' : 'You typed these, but Google Pay does not show them. Some may be cash or automatic payments, which is fine. If one is a payment you noted with a different amount, delete it, because the real one is now here too.'), h('ul.list', {}, l.map(txRow)), h('div.acts', {}, btn('Leave them', () => { closeDlg(); if (p.count.sort) sortView(); }, '.main')))); }
  if (p.count.sort) sortView(); else toast(`${acc ? accName(acc) : 'Google Pay'} is up to date.`);
}

// ---------- sync with a private GitHub repo ----------
let sync = { state: cfg ? 'ok' : 'local', msg: '' }, timer, busy = false, again = false;
const to64 = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 32768) o += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(o); };
const bytes = s => Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)), from64 = s => new TextDecoder().decode(bytes(s)), b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const pack = r => JSON.stringify({ app: 'ledger', version: 1, records: JSON.parse(C.stable(r)) }).replace(/\},"/g, '},\n"');
function check(o) { const r = o?.app === 'ledger' && o.records; if (!r || typeof r !== 'object' || Array.isArray(r)) throw Error('This is not a Bahi file.'); for (const x of Object.values(r)) if (!x || typeof x !== 'object' || typeof x.k !== 'string' || (x.k === 'tx' && !x.x && (!Number.isSafeInteger(x.a) || !/^\d{4}-\d\d-\d\d$/.test(x.d) || !['in', 'out', 'move'].includes(x.type)))) throw Error('Part of this Bahi file is damaged.'); return r; }
async function gh(path, opt = {}, c = cfg) {
  let r; try { r = await fetch('https://api.github.com' + path, { ...opt, cache: 'no-store', headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } }); } catch { throw Object.assign(Error('No connection. Your changes are saved here and will sync later.'), { offline: true }); }
  if (r.status === 401) throw Error('GitHub no longer accepts this access token. Make a new one and connect again.'); if (r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0')) throw Error('GitHub asks to wait a little. It will be tried again.'); return r;
}
let stale = false; function refresh() { if (stale && !$('#dlg').open && !$('#entry')?.value) render(); } // never redraw while something is being typed
function setSync(s, msg = '') { sync = { state: s, msg }; const b = $('#sync'); if (b) b.textContent = { local: 'Not synced', busy: 'Syncing', ok: 'Synced', offline: 'Offline', error: 'Sync problem' }[s]; }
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
function settings() {
  const here = location.origin + location.pathname.replace(/index\.html$/, ''), reps = live(R, 'rec'), f = h('input', { type: 'file', accept: '.json', hidden: true, onchange: async () => { try { const r = check(JSON.parse(await f.files[0].text())); R = C.adopt(R, r); Object.assign(R, C.fixOpening(R)); LS.set('data', R); schedule(); closeDlg(); render(); loadNavs(); toast('File added.'); } catch (e) { toast(e instanceof SyntaxError ? 'This is not a Bahi file.' : e.message); } } });
  const cal = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('Add Google Pay statement to Bahi') + '&details=' + encodeURIComponent(here + '?statement') + '&recur=' + encodeURIComponent('RRULE:FREQ=MONTHLY;BYMONTHDAY=1') + '&dates=' + (() => { const d = (C.addMonths(today().slice(0, 7), 1) + '-01').replace(/-/g, ''); return `${d}T200000/${d}T201000`; })();
  const mine = ['spend', 'earn'].flatMap(k => (R.pref?.[k] || []).map(c => [k, c]));
  dialog(h('div.stack', {}, h('div.head', {}, h('h2', {}, 'Settings'), btn('Close', closeDlg)),
    h('h3', {}, 'Open by itself after you pay (Android)'), h('p', {}, 'The free app MacroDroid can open Bahi the moment you leave your UPI app.'),
    h('ol.how', {}, h('li', {}, 'Install MacroDroid from the Play Store and add a macro.'), h('li', {}, 'Trigger: Application Launched/Closed, then Application Closed. Tick the UPI apps you pay with.'), h('li', {}, 'Action: Open Website, with this address: ', h('code', {}, here + '?add')), h('li', {}, 'Save it. If you only checked something, just go back.')),
    h('h3', {}, 'Monthly reminder'), h('p', {}, 'Once a month, add the Google Pay statement for the month that ended. ', ext(cal, 'Add a reminder for the 1st to Google Calendar'), '.'),
    h('h3', {}, 'Repeats every month'), reps.length ? h('ul.list', {}, reps.map(r => h('li', {}, h('div.row', {}, h('div.g', {}, h('b', {}, r.tx.n || 'Moved'), h('span', {}, `Day ${r.day}, ${money(r.tx.a)}`)), btn('Stop', () => { const { id, ...x } = r; commit({ [id]: { ...x, x: 1 } }); settings(); }))))) : h('p.soft', {}, 'Nothing yet. Open an entry such as rent or a SIP and tick “Repeats every month”.'),
    mine.length ? [h('h3', {}, 'Your own categories'), h('div.chips', {}, mine.map(([k, c]) => h('button', { type: 'button', 'aria-label': 'Remove ' + c, onclick: () => { pref({ [k]: R.pref[k].filter(z => z !== c) }); settings(); } }, c, ' ×')))] : null,
    h('h3', {}, 'Data'), h('div.acts', {}, btn('Sync', syncDialog), btn('Download backup', () => save(`bahi-backup-${today()}.json`, pack(R), 'application/json')), btn('Add a data file', () => f.click()), btn('Download as CSV', csv), f)));
}

// ---------- frame ----------
function dialog(x) { const d = $('#dlg'); d.replaceChildren(x); if (!d.open) d.showModal(); d.scrollTop = 0; }
function closeDlg() { const d = $('#dlg'); if (d.open) d.close(); }
let tt; function toast(t, act, on) { clearTimeout(tt); const x = $('#toast'); x.replaceChildren(h('div', {}, h('span', {}, t), act && h('button', { type: 'button', onclick: () => { x.replaceChildren(); on(); } }, act))); tt = setTimeout(() => x.replaceChildren(), act ? 7000 : 4500); }
const VIEWS = { home: ['Home', home], entries: ['Entries', entries], charts: ['Charts', charts], accounts: ['Accounts', accounts] };
function go(v) { view = v; shown = 60; render(); scrollTo(0, 0); }
function render() {
  stale = false;
  const has = accs().length, e = $('#entry')?.value; drawCover(); if (e && $('#entry')) { $('#entry').value = e; $('#entry').dispatchEvent(new Event('input')); }
  $('#main').className = has && view === 'home' ? 'home' : ''; $('#main').replaceChildren(...(has ? VIEWS[view][1]() : welcome()).filter(Boolean));
  $('#nav').replaceChildren(...(has ? Object.entries(VIEWS).map(([k, [t]]) => h('button', { type: 'button', 'aria-current': view === k ? 'page' : null, onclick: () => { if (k === 'entries') filt = { q: '', acc: '', cat: '', ym: '' }; go(k); } }, t)) : []));
}
async function start() {
  const rn = { ...C.renamed(R), ...C.fixOpening(R) }; if (Object.keys(rn).length) commit(rn, true);
  render(); runRepeats(); loadNavs(); const q = new URLSearchParams(location.search); if (location.search) history.replaceState(null, '', location.pathname);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!cfg) { const o = await locked(); if (o) unlockDialog(o); } else syncNow();
  if (!accs().length) return;
  if (q.has('add')) { const i = $('#entry'); if (q.get('add')) { i.value = q.get('add'); i.dispatchEvent(new Event('input')); } i.focus(); }
  if (q.has('statement')) { let f; try { const c = await caches.open('ledger-shared'), r = await c.match('file'); if (r) { f = new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'statement')); await c.delete('file'); } } catch {} importView(null, f); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (cfg && timer) syncNow(); } else { runRepeats(); loadNavs(); syncNow(); } });
$('#dlg').addEventListener('close', () => setTimeout(refresh));
addEventListener('online', () => syncNow());
start();
