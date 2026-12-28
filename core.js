// Everything here is plain calculation: no page, no network. Money is always whole paise.

// ---------- dates and money ----------
const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const dayGap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`; };
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const realDate = (y, m, d) => { y = +y; if (y < 100) y += 2000; const t = new Date(Date.UTC(y, m - 1, +d)); return y > 1990 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === +d ? `${y}-${pad(m)}-${pad(+d)}` : null; };
export function parseDate(v) {
  if (typeof v === 'number') return v > 30000 && v < 70000 ? addDays('1899-12-30', Math.floor(v)) : null; // spreadsheet day number
  const s = String(v ?? '').trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d\d)-(\d\d)/))) return realDate(m[1], +m[2], m[3]);
  if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d\d)(?!\d)/))) return realDate(m[3], +m[2], m[1]);
  if ((m = s.match(/^(\d{1,2})[-\/ ]?([a-z]{3})[a-z]*[-\/, ]*(\d{4}|\d\d)(?!\d)/i))) { const k = MON.indexOf(m[2].toLowerCase()); return k < 0 ? null : realDate(m[3], k + 1, m[1]); }
  return null;
}
export const money = (p, dec) => (p < 0 ? '−' : '') + '₹' + (Math.abs(p) / 100).toLocaleString('en-IN', dec || p % 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 });
export function toPaise(v) {
  if (typeof v === 'number') return Math.round(v * 100);
  const s = String(v ?? '').replace(/^="?|"$|[₹,\s]/g, '').replace(/^(rs|inr)\.?/i, ''), m = s.match(/^\(?([-+−]?)(\d+(?:\.\d+)?|\.\d+)\)?(cr|dr)?\.?$/i);
  return m ? Math.round(+m[2] * 100) * (/[-−]/.test(m[1]) || /^\(/.test(s) || /dr/i.test(m[3] || '') ? -1 : 1) : null;
}

// ---------- categories ----------
export const SPEND = ['Food & drinks', 'Snacks', 'Weekend', 'Groceries', 'Transport', 'Bills & utilities', 'Shopping', 'Health', 'Fun', 'Travel', 'Family and gifts', 'Education', 'Fees and charges', 'Other', 'Unaccounted'];
export const EARN = ['Salary or stipend', 'Interest', 'Refund', 'Other income'];
const WORDS = [
  ['Snacks', /coffee|\bchai\b|\btea\b|snack|chocolate|biscuit|ice ?cream|vada ?pav|chikki|cold drink|bournvita|juice|bakery/i],
  ['Food & drinks', /zomato|swiggy(?!.*insta)|restaurant|cafe|lunch|dinner|breakfast|canteen|\bmess\b|hotel|biryani|dosa|pizza|burger|food|eatery|hospitality?\b|eatclub|mcdonald|mc donald|burger king|sbarro|caterers|dhaba|sweets|\bmeal/i],
  ['Groceries', /grocer|bigbasket|blinkit|zepto|instamart|dmart|supermarket|\bmart\b|vegetable|fruit|\bmilk|kirana|provision|\bstores?\b/i],
  ['Transport', /\buber\b|\bola\b|rapido|\bauto\b|\bcab\b|taxi|\bbus\b|metro|petrol|petroleum|metro rail|diesel|\bfuel|parking|fastag|\btoll\b|bpcl|hpcl|indian ?oil/i],
  ['Travel', /irctc|flight|indigo|air ?india|makemytrip|goibibo|redbus|oyo|\btrain\b|airbnb/i],
  ['Bills & utilities', /\brent\b|electric|bescom|msedcl|mahadiscom|airtel|\bjio\b|\bvi\b|vodafone|bsnl|recharge|broadband|wifi|\bgas\b|water bill|\bbill\b|billdesk/i],
  ['Shopping', /amazon|flipkart|myntra|meesho|ajio|decathlon|croma|ikea|clothes|shoes|shopping/i],
  ['Health', /pharma|medic|hospital\b|lenskart|clinic|doctor|apollo|1mg|dental|\bgym\b|\blab\b/i],
  ['Fun', /district|netflix|spotify|youtube|hotstar|prime video|bookmyshow|movie|cinema|\bpvr\b|steam|game/i],
  ['Family and gifts', /\bgift|\bamma\b|\bappa\b|\bmom\b|\bdad\b|\bhome\b/i],
  ['Education', /\bbooks?\b|book ?stores?|course|tuition|exam|xerox|print|stationer/i],
  ['Fees and charges', /charge|chrg|\bfee\b|penalty|min bal/i]];
const EARNWORDS = [['Interest', /interest|\bint\.?\s?(pd|cr|paid)|sbint|credit interest/i], ['Refund', /refund|revers|cashback|\brev\b/i], ['Salary or stipend', /salary|stipend|fellowship|csir|\bjrf\b|scholarship/i]];
export const guessCat = (text, type) => (type === 'in' ? EARNWORDS : WORDS).find(([, re]) => re.test(text))?.[0] || null;
export const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const ruleId = (name, type) => `rule:${type === 'in' ? 'in:' : ''}${key(name)}`;
export const live = (R, k) => Object.entries(R).filter(([, x]) => x.k === k && !x.x).map(([id, x]) => ({ id, ...x }));

// ---------- one-line entry ----------
export function findAcc(accs, s) {
  const q = key(s); if (q.length < 2) return null;
  return accs.find(a => key(a.name) === q) || accs.find(a => key(a.name.split(/\s+/)[0]) === q) || (q.length > 3 && accs.find(a => key(a.name).startsWith(q))) || null;
}
export function splitEntries(text) {
  const parts = text.split(/\n|;|,(?=\s)|,(?=[a-z])/i).map(s => s.trim()).filter(Boolean);
  return parts.length > 1 && parts.every(p => /\d/.test(p)) ? parts : text.trim() ? [text.trim().replace(/\n/g, ' ')] : [];
}
export function parseEntry(text, { accs, R, today, from }) {
  let s = ' ' + text.trim() + ' ', d = today, m;
  const cut = re => (m = s.match(re)) && (s = s.replace(m[0], ' '), m);
  if (cut(/\sday before yesterday\s/i)) d = addDays(today, -2);
  else if (cut(/\syesterday\s/i)) d = addDays(today, -1);
  else if (cut(/\stoday\s/i)) d = today;
  else if (cut(/\s(?:on\s+)?(\d{1,2})[\/](\d{1,2})(?:[\/](\d{4}|\d\d))?\s/i)) { d = realDate(m[3] || today.slice(0, 4), +m[2], m[1]) || today; if (!m[3] && d > today) d = realDate(today.slice(0, 4) - 1, +m[2], m[1]) || today; }
  else if (cut(/\s(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s/i)) { const k = MON.indexOf(m[2].toLowerCase()) + 1; d = realDate(today.slice(0, 4), k, m[1]) || today; if (d > today) d = realDate(today.slice(0, 4) - 1, k, m[1]) || today; }
  else if (cut(/\son\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s/i)) { const ym = today.slice(0, 7); d = realDate(ym.slice(0, 4), +ym.slice(5), m[1]) || today; if (d > today) { const p = addMonths(ym, -1); d = realDate(p.slice(0, 4), +p.slice(5), m[1]) || today; } }
  else if (cut(/\s(?:on|last)\s+(sun|mon|tue|wed|thu|fri|sat)[a-z]*\s/i)) { const w = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(m[1].toLowerCase()), t = new Date(today + 'T00:00:00Z').getUTCDay(); d = addDays(today, -((t - w + 7) % 7 || 7)); }
  // The amount is the largest number, so "2 coffees 80" and "iphone 15 70000" both work.
  let best = null;
  for (const n of s.matchAll(/(?<=\s)([+]?)(?:₹|rs\.?|inr)?\s?(\d[\d,]*(?:\.\d{1,2})?(?:\+\d[\d,]*(?:\.\d{1,2})?)*)(k|l|lakh)?(?:\/-)?(?=\s)/gi)) {
    const v = n[2].split('+').reduce((t, x) => t + Math.round(+x.replace(/,/g, '') * 100), 0) * (/^k$/i.test(n[3] || '') ? 1000 : n[3] ? 1e5 : 1);
    if (!best || v > best.v) best = { v, plus: !!n[1], at: n.index, len: n[0].length };
  }
  if (!best || !best.v) return null;
  s = (s.slice(0, best.at) + ' ' + s.slice(best.at + best.len)).replace(/\s+/g, ' ').trim();
  const out = { k: 'tx', a: Math.round(best.v), d };
  // Between your own accounts
  if ((m = s.match(/^(?:moved?|transfer(?:red)?|sent|sip|invest(?:ed)?)?\s*(?:from\s+)?(.*?)\s*(?:->|→|>|\b(?:in)?to\b)\s*(.+)$/i))) {
    const b = findAcc(accs, m[2]), a = m[1] ? findAcc(accs, m[1]) : accs.find(x => x.id === from);
    if (a && b && a.id !== b.id) return { ...out, type: 'move', n: '', from: a.id, to: b.id };
  }
  let acc = null; const spend = accs.filter(a => a.kind !== 'inv' && a.kind !== 'owe'), fund = findAcc(accs.filter(a => a.kind === 'inv'), s);
  if (fund && from) return { ...out, type: 'move', n: '', from, to: fund.id }; // "500 gold" means money put into gold
  if ((m = s.match(/^(.*?)\s*\b(?:from|via|by|using|in|into|to|with)\s+(\S+(?:\s\S+)?)$/i)) && (acc = findAcc(spend, m[2]))) s = m[1];
  else if ((m = s.match(/^(.*?)\s*(\S+)$/)) && (acc = findAcc(spend, m[2]))) s = m[1];
  s = s.replace(/^(?:for|on|paid|spent)\s+/i, '').trim();
  const type = best.plus || /\b(stipend|salary|refund|received|cashback|interest)\b/i.test(s) ? 'in' : 'out';
  const rule = R[ruleId(s, type)];
  if (type === 'out' && rule?.to && !rule.x && R[rule.to] && !R[rule.to].x) return { ...out, type: 'move', n: s, from: acc?.id || from, to: rule.to };
  const cat = (rule && !rule.x && rule.cat) || guessCat(s, type) || (type === 'in' ? 'Other income' : 'Other');
  return { ...out, type, n: s, cat, [type === 'in' ? 'to' : 'from']: acc?.id || from };
}

// ---------- bank descriptions ----------
const NOISE = /^(ach [dc]|ecs [dc]|neft\*.*|upi|upiout|upiin|upi out|upi in|dr|cr|p2m|p2p|p2a|neft|imps|rtgs|mmt|inf|ach|nach|transfer|to transfer|by transfer|to transfer ?- ?upi|by transfer ?- ?upi|wdl tfr|dep tfr|wdl tfr upi|dep tfr upi|to|by|payment|upi payment|paid via.*|na|null|sbin|cnrb|fdrl|hdfc|icic|utib|yesb|kkbk|punb|barb|idib|ubin|\d.*|x+\d*)$/i;
const tidy = name => { const c = name.replace(/@.*$/, '').replace(/[*_]+/g, ' ').replace(/\s+/g, ' ').trim(); return !/[a-z]/.test(c) || /^[a-z0-9.]+$/.test(c) ? c.toLowerCase().replace(/(^|[\s.])([a-z])/g, (x, a, b) => a + b.toUpperCase()) : c; };
export function readNarration(desc) {
  const t = String(desc || '').replace(/\s+/g, ' ').trim();
  const parts = t.split(t.includes('/') ? '/' : /\s-\s|-|:/).map(x => x.trim());
  const at = parts.findIndex(p => /^\d{12}$/.test(p.replace(/\s/g, '')));
  const ref = at >= 0 ? parts[at].replace(/\s/g, '') : (t.match(/(?<!\d)\d{12}(?!\d)/) || [])[0] || null;
  if (/\batm\b|cash wdl|cwdr|cash withdrawal|atw\b|nfs/i.test(t) && !/upi/i.test(t)) return { name: 'Cash withdrawal', ref, cash: true };
  if (/interest|\bint\.? ?(pd|cr|paid)|sbint/i.test(t) && !/upi/i.test(t)) return { name: 'Interest', ref };
  const ok = p => p && /[a-z]{2}/i.test(p) && !NOISE.test(p);
  const name = (at >= 0 && parts.slice(at + 1).find(ok)) || parts.filter(ok)[0] || t || 'No description';
  return { name: tidy(name), ref };
}

// ---------- statements ----------
// The bank prints a balance on every line. The change in balance gives the direction of each payment and checks the reading.
export function settle(rows, opening) {
  if (!rows.length) return { rows, good: 0, bad: 0 };
  const fits = l => l.reduce((n, r, i) => n + (i && Math.abs(r.bal - l[i - 1].bal) === Math.abs(r.amt) ? 1 : 0), 0);
  const back = [...rows].reverse(); if (fits(back) > fits(rows) || (rows.length > 1 && fits(back) === fits(rows) && rows[0].d > rows.at(-1).d)) rows = back;
  let bad = 0;
  rows = rows.map((r, i) => {
    const was = i ? rows[i - 1].bal : opening, a = Math.abs(r.amt);
    if (was != null && Math.abs(r.bal - was) === a) return { ...r, amt: r.bal - was };
    if (i || opening != null) bad++;
    return { ...r, amt: (r.sign || (/\bcr\b|by transfer|credit|deposit/i.test(r.desc) ? 1 : -1)) * a, bad: i > 0 };
  });
  return { rows, good: rows.length - bad, bad };
}
const kindOf = h => {
  const t = String(h ?? '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  if (!t || t.length > 40) return null;
  if (/^(dr cr|cr dr|type|tran type|debit credit)$/.test(t)) return 'ind';
  if (/balance|^bal/.test(t)) return 'bal';
  if (/date|^txn dt/.test(t)) return 'date';
  if (/debit|withdraw|^dr\b|paid out/.test(t)) return 'dr';
  if (/credit|deposit|^cr\b|paid in/.test(t)) return 'cr';
  if (/chq|cheque|\bref|tran id|branch|code/.test(t)) return 'ref';
  if (/desc|narrat|partic|remark|detail/.test(t)) return 'desc';
  if (/amount/.test(t)) return 'amt';
  return null;
};
export function parseGrid(grid) {
  let head = -1, col = {}, opening = null;
  grid.some((r, i) => { const c = {}; r.forEach((x, j) => { const k = kindOf(x); if (k && !(k in c)) c[k] = j; }); if ('date' in c && 'bal' in c && ('dr' in c || 'cr' in c || 'amt' in c)) { head = i; col = c; return true; } });
  if (head < 0) throw Error('No table with a date and a balance column was found in this file.');
  const text = v => String(v ?? '').replace(/^="?|"$/g, '').trim(), rows = [];
  for (const r of grid.slice(head + 1)) {
    const bal = toPaise(text(r[col.bal])), d = parseDate(typeof r[col.date] === 'number' ? r[col.date] : text(r[col.date]));
    const dr = 'dr' in col ? toPaise(text(r[col.dr])) || 0 : 0, cr = 'cr' in col ? toPaise(text(r[col.cr])) || 0 : 0;
    if (bal == null) continue;
    if (/opening|brought|b\/f/i.test(r.map(text).join(' ')) && !dr && !cr) { opening = bal; continue; }
    if (!d) continue;
    let amt = cr ? Math.abs(cr) : -Math.abs(dr);
    if (!dr && !cr && 'amt' in col) { amt = toPaise(text(r[col.amt])) || 0; if (amt > 0 && /^d/i.test(text(r[col.ind]))) amt = -amt; }
    if (amt) rows.push({ d, desc: text(r[col.desc]), amt, sign: Math.sign(amt), bal, ref2: text(r[col.ref]) });
  }
  return { ...settle(rows, opening), head: grid.slice(0, head).flat().map(text).join(' ') };
}
// pages: list of pages, each a list of {s, x, y, w}. y grows downwards.
export function parsePdf(pages) {
  const AMT = /(?<![\d.,\/])(-?\d[\d,]*\.\d{2})(?![\d])\s*(cr|dr)?\b/gi, out = [];
  let opening = null, headText = '', hx = null, top = null;
  const DATE = /^(?:\d{1,4}\s+)?(\d{1,2}[-\/.]\d{1,2}[-\/.](?:\d{4}|\d\d)(?!\d)|\d{4}-\d\d-\d\d|\d{1,2}[- ][a-z]{3,9}[-, ]+(?:\d{4}|\d\d)(?!\d))/i, PART = /^(?:\d{1,4}\s+)?(\d{1,2}[- ](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)-?\b/i;
  pages.forEach((items, pi) => {
    const lines = [];
    for (const it of items.filter(i => i.s.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) { const l = lines.at(-1); l && Math.abs(l.y - it.y) < 3 ? l.i.push(it) : lines.push({ y: it.y, i: [it] }); }
    for (const l of lines) { l.i.sort((a, b) => a.x - b.x); l.t = l.i.map(i => i.s.trim()).join(' ').replace(/\s+/g, ' '); }
    // Headings can wrap onto two lines, so look at each line together with the next one.
    let hi = -1;
    lines.some((l, n) => { const both = l.t + ' ' + (lines[n + 1]?.t || ''); if (/balance/i.test(both) && /date/i.test(both) && /debit|withdraw|credit|deposit|amount/i.test(both) && !AMT.test(both)) { AMT.lastIndex = 0; hi = /balance/i.test(l.t) && /date/i.test(l.t) ? n : n + 1; const at = re => [l, lines[n + 1]].flatMap(q => q?.i || []).find(i => re.test(i.s)); const a = at(/debit|withdraw/i), b = at(/credit|deposit/i); if (a && b) hx = { dr: a.x + a.w / 2, cr: b.x + b.w / 2 }; return true; } AMT.lastIndex = 0; });
    if (!pi) headText = lines.slice(0, hi < 0 ? 12 : hi).map(l => l.t).join(' ');
    const body = lines.slice(hi + 1), dates = [];
    body.forEach((l, n) => {
      const am = [...l.t.matchAll(AMT)];
      if (/opening balance|brought forward|\bb\/f\b/i.test(l.t) && am.length === 1) { if (opening == null) opening = toPaise(am[0][1]) * (/dr/i.test(am[0][2] || '') ? -1 : 1); l.skip = true; return; }
      if (/closing balance|statement summary|page \d+|page no|computer generated|\btotal\b/i.test(l.t)) { l.skip = true; return; }
      let m = l.t.match(DATE), d = m && parseDate(m[1]);
      if (!d && (m = l.t.match(PART))) { const yr = [body[n + 1], body[n + 2], body[n - 1]].map(q => q?.t.match(/^(20\d\d)\b/)?.[1]).find(Boolean); d = yr && parseDate(m[1].replace(/-/g, ' ') + ' ' + yr); }
      if (d) dates.push({ n, d, cut: m[0], am });
    });
    const centred = dates.length && dates.every(q => q.am.length > 1) && body.slice(0, dates[0].n).some(l => !l.skip);
    if (top == null && dates.length) top = !centred;
    dates.forEach((q, j) => {
      const next = dates[j + 1]?.n ?? body.length, l = body[q.n];
      let am = q.am, from = l;
      if (am.length < 2) for (let n = q.n + 1; n < next && am.length < 2; n++) { const f = [...body[n].t.matchAll(AMT)]; if (f.length) { am = [...am, ...f]; from = body[n]; } }
      const nz = am.filter((a, n) => n === am.length - 1 || toPaise(a[1])); if (nz.length < 2) return;
      const bal = nz.at(-1), a = nz.at(-2), near = (n) => { if (top) return n > q.n && n < next; const y = body[n].y, g = i => i in dates ? Math.abs(body[dates[i].n].y - y) : 1e9; return n !== q.n && g(j) <= g(j - 1) && g(j) < g(j + 1); };
      const strip = t => t.replace(AMT, ' ');
      const words = body.map((b, n) => b.skip ? '' : n === q.n ? strip(b.t.replace(q.cut, ' ')) : near(n) ? strip(b.t).replace(/^20\d\d\b/, '') : '').join(' ')
        .replace(/(^|\s)\d{1,2}[-\/. ](?:\d{1,2}|[a-z]{3})[-\/. ]\d{2,4}(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim();
      const item = from.i.find(i => i.s.includes(a[1])), mid = item && item.x + item.w / 2;
      out.push({ d: q.d, desc: words, amt: Math.abs(toPaise(a[1])), bal: toPaise(bal[1]) * (/dr/i.test(bal[2] || '') ? -1 : 1), sign: hx && item ? (Math.abs(mid - hx.dr) < Math.abs(mid - hx.cr) ? -1 : 1) : 0 });
    });
  });
  if (!out.length) throw Error('No payments were found in this PDF. If it is a scanned picture, download the statement from net banking instead.');
  return { ...settle(out, opening), head: headText };
}

// ---------- adding a statement to the ledger ----------
const side = (x, acc) => x.from === acc ? -1 : x.to === acc ? 1 : 0;
export const seenBy = (x, acc) => (x.b || []).some(b => b.startsWith(`b:${acc}:`));
const from = (x, k) => (x.b || []).some(b => b.startsWith(k));
// Rows from a bank statement or from Google Pay become entries. First every row is matched with what is already here, the closest pairs first. Only then are new entries made, so they can copy how you filed the same payee before.
function plan(R, rows, now, seen) {
  const N = {}, get = id => N[id] || R[id], put = (id, x) => { N[id] = { ...x, m: now }; };
  const known = new Set(Object.values(R).flatMap(x => x.b || [])), count = { fresh: 0, matched: 0, moves: 0, known: 0, sort: 0, split: 0 };
  const accs = live(R, 'acc'), cash = accs.find(a => a.kind === 'cash'), ids = new Set(live(R, 'tx').map(x => x.id)), typed = x => !(x.b || []).length;
  const todo = rows.filter(r => { if (known.has(r.bid)) { count.known++; return false; } known.add(r.bid); return true; }), left = new Set(todo), used = new Set(), pairs = [];
  for (const r of todo) for (const id of ids) {
    const x = R[id]; if (x.a !== r.a || x.gap || seen(x, r)) continue;
    const dir = r.out ? -1 : 1, same = x.type !== 'move' && (x.type === 'out') === r.out, g = Math.abs(dayGap(x.d, r.d)); let k = null;
    if (r.ref && x.ref) { if (x.ref === r.ref) k = x.type === 'move' || same ? -2 : side(x, r.acc) ? null : -1; }             // the same payment, or its other half in another of your banks
    else if (g <= 3 && (typed(x) || side(x, r.acc))) {
      const near = g + (r.c && x.c && x.d === r.d ? Math.min(.5, Math.abs(r.c - x.c) / 36e6) : 0);
      if (x.type === 'move') { if (side(x, r.acc) === dir && (!r.self || x.to === r.self)) k = near; } else if (same && !r.self) k = side(x, r.acc) ? near : g <= 1 ? 10 + near : null; // typed by hand, maybe under the wrong bank
    }
    if (k != null) pairs.push([k, r, id]);
  }
  const join = (r, id, k) => {
    const x = { ...get(id) }, mine = typed(x), f = r.out ? 'from' : 'to'; x.b = [...(x.b || []), r.bid]; if (r.ref) x.ref = r.ref;
    if (k === -1) { x.type = 'move'; x[f] = r.acc; delete x.cat; delete x.s; count.moves++; } else { count.matched++; if (x.type !== 'move' && mine) x[f] = r.acc; if (mine && x.type !== 'move' || r.self && mine) { x.d = r.d; if (r.c) x.c = r.c; } }
    if (r.c && !mine && x.n === x.p) x.n = r.name; if (!x.p || r.c) x.p = r.name; put(id, x); left.delete(r); used.add(id);
  };
  pairs.sort((p, q) => p[0] - q[0]); const pair = ok => pairs.forEach(([k, r, id]) => { if (ok(k) && left.has(r) && !used.has(id)) join(r, id, k); });
  pair(k => k < 1);
  // Google Pay gives times, so it can also find one typed entry that was really two or three payments, and payments you noted days early or late.
  if (rows[0]?.c) {
    const open = () => [...ids].filter(id => { const x = get(id); return typed(x) && !x.gap && x.type === 'out'; });
    for (const id of open()) {
      const x = get(id), timed = Math.abs(dayGap(iso(new Date(x.c || 0)), x.d)) < 1, c = [...left].filter(r => r.out && !r.self && r.d === x.d && r.a < x.a && (!timed || Math.abs(r.c - x.c) < 4 * 36e5)); let best = null;
      const go = (i, set, t) => { if (t === x.a && set.length > 1) { const w = set.at(-1).c - set[0].c; if (!best || w < best.w) best = { set: [...set], w }; } else if (t < x.a && set.length < 3) for (let j = i; j < c.length; j++) go(j + 1, [...set, c[j]], t + c[j].a); }; go(0, [], 0);
      if (best && best.set.every(r => r.acc === best.set[0].acc)) { best.set.forEach((r, i) => { put(i ? r.bid : id, { ...x, a: r.a, d: r.d, c: r.c, from: r.acc, ref: r.ref, p: r.name, b: [r.bid] }); if (i) ids.add(r.bid); left.delete(r); }); used.add(id); count.split++; count.matched += best.set.length; }
    }
    pair(() => true);
    for (const id of open()) { const x = get(id), c = x.a >= 1e4 ? [...left].filter(r => r.out && !r.self && r.a === x.a && Math.abs(dayGap(r.d, x.d)) <= 10) : []; if (c.length === 1) join(c[0], id, 0); }
  }
  pair(() => true);
  const habit = (type, name) => {
    const m = {}; let n = 0; for (const id of ids) { const x = get(id); if (x.x || x.s || !x.p || key(x.p) !== key(name) || typed(x)) continue; const v = x.type === type ? x.cat : x.type === 'move' && type === 'out' && get(x.to)?.kind === 'inv' ? '>' + x.to : null; if (v) { m[v] = (m[v] || 0) + 1; n++; } }
    const [v, c] = Object.entries(m).sort((a, b) => b[1] - a[1])[0] || []; return c / n >= .6 && (v[0] !== '>' || c === n) && (n > 1 || !guessCat(name, type)) ? v : null;
  };
  const dead = new Set(Object.values(R).filter(x => x.x && x.ref).map(x => x.ref)), fresh = [];
  for (const r of left) {
    if (r.ref && dead.has(r.ref)) { count.known++; continue; }                                                                // you deleted this one before
    const type = r.out ? 'out' : 'in', x = { k: 'tx', type, a: r.a, d: r.d, n: r.name, p: r.name, b: [r.bid], c: r.c || now }, f = r.out ? 'from' : 'to'; if (r.ref) x.ref = r.ref; x[f] = r.acc;
    const rule = R[ruleId(r.name, type)], good = rule && !rule.x, h = habit(type, r.name); if (good && rule.name) x.n = rule.name;
    const ok = id => id && R[id] && !R[id].x && id !== r.acc ? id : null, other = r.self || (r.cash && r.out ? cash?.id : null) || ok(good && rule.to) || ok(!(good && rule.cat) && h?.[0] === '>' && h.slice(1));
    if (other) { x.type = 'move'; x[r.out ? 'to' : 'from'] = other; if (r.self) x.n = ''; count.moves += r.self ? 1 : 0; }
    else { x.cat = (good && rule.cat) || (h?.[0] !== '>' && h) || guessCat(r.name + ' ' + (r.more || ''), type); if (!x.cat) { x.cat = r.out ? 'Other' : 'Other income'; x.s = 1; count.sort++; } }
    fresh.push([r.bid, x]); if (!r.self) count.fresh++;
  }
  fresh.forEach(([id, x]) => { put(id, x); ids.add(id); });
  return { N, count, ids, get, put };
}
export function planImport(R, acc, rows, now) {
  const last = rows.at(-1), first = rows[0], list = rows.map(r => { const q = readNarration(r.desc); return { bid: `b:${acc}:${r.d}:${r.amt}:${r.bal}`, acc, d: r.d, a: Math.abs(r.amt), out: r.amt < 0, name: q.name, cash: q.cash, ref: q.ref || (/^\d{12}$/.test(r.ref2 || '') ? r.ref2 : null), more: /upi/i.test(r.desc) ? '' : r.desc }; });
  const { N, count, ids, get, put } = plan(R, list, now, (x, r) => seenBy(x, r.acc));
  // A guessed gap is replaced once the real payments behind it are known.
  for (const id of ids) { const x = get(id); if (x.gap && x.from === acc && first && x.gap >= addDays(first.d, -1) && x.d <= last.d) put(id, { ...x, x: 1 }); }
  const A = R[acc];
  if (last && (!A.bd || last.d >= A.bd)) put(acc, { ...A, bal: last.bal, bd: last.d, bt: now, bs: 1, sd: last.d });
  else if (last && (!A.sd || last.d > A.sd)) put(acc, { ...A, sd: last.d });
  const missing = [...ids].filter(id => { const x = get(id); return !x.x && !x.gap && !(x.b || []).length && x.type !== 'move' && side(x, acc) && first && x.d >= first.d && x.d < last.d; });
  return { N, count, missing };
}

// ---------- Google Pay statement ----------
export const isGpay = pages => { const t = (pages[0] || []).map(i => i.s).join(' '); return /Transaction statement period/i.test(t) && /Google Pay|UPI reference number/i.test(t); };
export function parseGpay(pages) {
  const rows = [], head = pages[0].map(i => i.s.trim()).filter(Boolean), num = s => toPaise(s), D = /^\d{1,2} [A-Z][a-z]{2}, \d{4}$/; let unread = 0;
  const under = w => { const h = pages[0].find(i => i.s.trim() === w), l = h && pages[0].filter(i => i.s.includes('₹') && i.y > h.y && i.y - h.y < 40 && Math.abs(i.x + i.w - h.x - h.w) < 25)[0]; return l ? num(l.s) : null; };
  const per = head.join(' ').match(/(\d{1,2} [A-Z][a-z]+ \d{4}) - (\d{1,2} [A-Z][a-z]+ \d{4})/);
  for (const page of pages) {
    const foot = Math.min(...page.filter(i => /^Note:/.test(i.s)).map(i => i.y), 1e9), items = page.filter(i => i.s.trim() && i.y < foot).sort((a, b) => a.y - b.y || a.x - b.x), at = items.filter(i => i.x < 100 && D.test(i.s.trim()));
    at.forEach((q, n) => {
      const box = items.filter(i => i.y >= q.y - 4 && i.y < (at[n + 1]?.y ?? foot) - 4), t = box.find(i => i.x < 100 && /^\d{1,2}:\d\d [AP]M$/i.test(i.s.trim()))?.s.match(/(\d+):(\d\d) ([AP])/i), amt = box.find(i => /^₹[\d,.]+$/.test(i.s.trim()));
      const text = box.filter(i => i !== amt && i.x >= 100).map(i => i.s.trim()).join(' ').replace(/\s+/g, ' '), m = text.match(/^(Paid to|Received from|Self transfer to) (.*?) UPI reference (?:number|no\.?):? ?(\d+) Paid (?:by|to) (.+)$/i), d = parseDate(q.s);
      if (!m || !amt || !t || !d) { unread++; return; }
      const hr = +t[1] % 12 + (/p/i.test(t[3]) ? 12 : 0), self = /^self/i.test(m[1]);
      rows.push({ d, c: Date.parse(`${d}T${pad(hr)}:${t[2]}:00+05:30`) + rows.length % 1000, a: num(amt.s), out: !/^received/i.test(m[1]), name: tidy(m[2]), self: self ? m[2] : null, ref: m[3], label: m[4] });
    });
  }
  if (!rows.length) throw Error('No payments were found in this Google Pay statement.');
  const add = f => rows.filter(f).reduce((t, r) => t + r.a, 0), sent = add(r => r.out && !r.self), got = add(r => !r.out);
  return { gpay: true, rows: rows.sort((a, b) => a.c - b.c), from: per ? parseDate(per[1]) : rows[0].d, to: per ? parseDate(per[2]) : rows.at(-1).d, sent, got, unread, agrees: !unread && sent === under('Sent') && got === under('Received') };
}
const FULL = { sbi: 'statebankofindia', pnb: 'punjabnationalbank', bob: 'bankofbaroda' };
export const whose = (accs, label) => { const l = key(label); return accs.find(a => { const k = key(a.name.split(/\s+/)[0]); return a.kind === 'bank' && (l.startsWith(FULL[k] || k) || l.startsWith(key(a.name))); })?.id || ''; };
// map: which of your accounts each bank name in the statement is
export function planGpay(R, g, map, now) {
  const { N, count, ids, get } = plan(R, g.rows.map(r => ({ ...r, bid: 'g:' + r.ref, acc: map[r.label], self: r.self ? map[r.self] : null })), now, x => from(x, 'g:'));
  const missing = [...ids].filter(id => { const x = get(id); return !x.x && !x.gap && !(x.b || []).length && x.type === 'out' && R[x.from]?.kind === 'bank' && x.d >= g.from && x.d <= g.to; });
  return { N, count, missing };
}
// You mark a payment as a move between your accounts: absorb the other bank's half if it is already here.
export function absorb(R, id, x) {
  if (x.type !== 'move') return null;
  for (const [j, y] of Object.entries(R)) if (j !== id && y.k === 'tx' && !y.x && y.type !== 'move' && y.a === x.a && Math.abs(dayGap(y.d, x.d)) <= 3 && (y.b || []).length)
    if ((y.type === 'in' && y.to === x.to && !seenBy(x, x.to)) || (y.type === 'out' && y.from === x.from && !seenBy(x, x.from))) return j;
  return null;
}

// ---------- balances ----------
export function balance(R, a, txs) {
  let t = a.bal || 0;
  for (const x of txs) { const s = side(x, a.id); if (s && (!a.bd || x.d > a.bd || (x.d === a.bd && (a.bs ? !seenBy(x, a.id) : (x.c || 0) > a.bt)))) t += s * x.a; }
  return t;
}
export function navOn(navs, d) { if (!navs?.length) return null; const n = navs.find(q => q[0] >= d); return (n || navs.at(-1))[1]; } // navs: [date, price], oldest first
// What you hold: the amounts last confirmed, plus every transfer in or out since then. Each transfer is one entry that also moves the bank balance.
// Quantity is fund units or grams of gold. If an entry has no quantity, it is worked out from the price and marked as an estimate.
export function holding(R, a, txs, navs) {
  const later = txs.filter(x => side(x, a.id) && (x.d > a.bd || (x.d === a.bd && (x.c || 0) > (a.bt || 0)))), net = later.reduce((t, x) => t + side(x, a.id) * x.a, 0), put = (a.put || 0) + net;
  if (!a.code && !a.wt) return { put, value: (a.bal || 0) + net, on: a.bd };
  let units = a.units || 0, est = 0, lost = 0;
  for (const x of later) { let q = x.q; if (!(q > 0)) { const p = a.wt ? a.rate / 100 : navOn(navs, x.d); if (p > 0) { q = x.a / 100 / p; est++; } else { q = 0; lost++; } } units += side(x, a.id) * q; }
  const price = a.wt ? a.rate / 100 : navs?.at(-1)?.[1];
  return price > 0 && !lost ? { put, units, est, value: Math.round(units * price * 100), on: a.wt ? a.rd : navs.at(-1)[0], price } : { put, units, est: est + lost, lost, value: (a.bal || 0) + net, on: a.bd };
}

// ---------- repeats ----------
export function dueRepeats(R, today, now) {
  const N = {}, txs = live(R, 'tx');
  for (const r of live(R, 'rec')) for (let ym = r.start; ym <= today.slice(0, 7); ym = addMonths(ym, 1)) {
    const [y, m] = ym.split('-').map(Number), d = `${ym}-${pad(Math.min(r.day, new Date(Date.UTC(y, m, 0)).getUTCDate()))}`, id = `r:${r.id}:${ym}`;
    if (d > today || R[id] || R[r.tx.to]?.hid || R[r.tx.from]?.hid || txs.some(x => (x.b || !x.rec) && x.a === r.tx.a && x.type === r.tx.type && x.from === r.tx.from && x.to === r.tx.to && Math.abs(dayGap(x.d, d)) <= 3)) continue;
    N[id] = { k: 'tx', ...r.tx, d, c: now, m: now, rec: r.id };
  }
  return N;
}

// ---------- merging two devices: for each record, the later change wins ----------
export const stable = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);
export function merge(a, b) {
  const o = { ...a };
  for (const [id, y] of Object.entries(b)) { const x = o[id]; if (!x || (y.m || 0) > (x.m || 0) || ((y.m || 0) === (x.m || 0) && stable(y) > stable(x))) o[id] = y; }
  const t = o.reset?.m; if (t) for (const id in o) if (id !== 'reset' && (o[id].m || 0) <= t) delete o[id]; // everything was erased at this time, on every device
  return o;
}

// ---------- adding a file to a ledger that is already in use ----------
// Accounts with the same name are the same account, even if they were made separately.
export function adopt(R, file) {
  const mine = live(R, 'acc').filter(a => !a.hid), to = {}, out = {};
  for (const [id, a] of Object.entries(file)) if (a.k === 'acc' && !a.x && !R[id]) { const m = mine.find(q => key(q.name) === key(a.name) && (q.kind === 'inv') === (a.kind === 'inv')); if (m) { to[id] = m.id; if (!m.bd && a.bd) out[m.id] = { ...R[m.id], bal: a.bal, bd: a.bd, bt: a.bt, m: Date.now() }; } }
  const f = v => to[v] || v, t = R.reset?.m || 0;
  const keep = (id, y) => { const o = R[id]; return o?.k === 'tx' && !o.x && y.k === 'tx' && (o.b || []).length && !(y.b || []).length && (y.m || 0) > (o.m || 0) ? { ...y, b: o.b, ref: o.ref, p: o.p, d: o.d, c: o.c } : y; }; // a corrected entry keeps its link to the statement
  for (const [id, x] of Object.entries(file)) { if (to[id]) continue; const y = { ...x }; for (const k of ['from', 'to']) if (y[k]) y[k] = f(y[k]); if (y.tx) y.tx = { ...y.tx, ...(y.tx.from && { from: f(y.tx.from) }), ...(y.tx.to && { to: f(y.tx.to) }) }; if (id === 'pref' && R.pref) continue; if (id === 'reset') continue; if ((y.m || 0) <= t) y.m = t + 1; out[id] = keep(id, y); }
  return merge(R, out);
}
export function renamed(R) { // categories that got new names
  const N = { 'Eating out': 'Food & drinks', 'Rent and bills': 'Bills & utilities' }, ch = {};
  for (const [id, x] of Object.entries(R)) if (N[x.cat]) ch[id] = { ...x, cat: N[x.cat] }; else if (N[x.tx?.cat]) ch[id] = { ...x, tx: { ...x.tx, cat: N[x.tx.cat] } };
  return ch;
}
// The first import file dated the opening balances a day early, so payments made earlier that same day were counted twice.
export function fixOpening(R) { const ch = {}; for (const [id, a] of Object.entries(R)) if (a.k === 'acc' && a.kind === 'bank' && a.bd === '2026-09-22' && a.bt === 0) ch[id] = { ...a, bd: '2026-09-23', bt: Date.parse('2026-09-23T12:00:00+05:30') + 60000 }; return ch; }
