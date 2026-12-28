// Themes and the settings that change them. Everything is worked out from a few choices, and text colours are adjusted until they are readable.
const hex = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : null;
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const lum = c => { const [r, g, b] = rgb(c).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
export const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
export const readable = (c, bg, want = 4.5) => { const to = lum(bg) > .22 ? '#000000' : '#ffffff'; let o = c; for (let i = 1; i <= 25 && ratio(o, bg) < want; i++) o = mix(c, to, i / 25); return o; };
const inkOn = bg => ratio('#ffffff', bg) >= 4.5 ? '#ffffff' : ratio('#14110f', bg) >= ratio('#ffffff', bg) ? '#14110f' : '#ffffff';

export const FONTS = { inter: 'Inter', geist: 'Geist', bricolage: 'Bricolage', anek: 'Anek', fraunces: 'Fraunces', mono: 'JetBrains', system: 'system-ui' };
export const FONTNAMES = { inter: 'Inter', geist: 'Geist', bricolage: 'Bricolage', anek: 'Anek', fraunces: 'Fraunces', mono: 'Typewriter', system: 'Your device’s' };
export const THEMES = {
  monsoon: { name: 'Monsoon', bg: '#e7efed', card: '#ffffff', accent: '#0f5c5a', top: 'block', shape: 'cards', round: 20, nums: 'bricolage', text: 'inter' },
  jamun: { name: 'Jamun', bg: '#f0eaf4', card: '#ffffff', accent: '#5a2a72', top: 'block', shape: 'cards', round: 24, nums: 'bricolage', text: 'inter' },
  marigold: { name: 'Marigold', bg: '#fff3cf', card: '#fffdf7', accent: '#f4ae1a', top: 'block', shape: 'cards', round: 16, nums: 'anek', text: 'anek' },
  khata: { name: 'Khata', bg: '#f5ecec', card: '#ffffff', accent: '#8e1b2e', top: 'block', shape: 'cards', round: 6, nums: 'anek', text: 'anek' },
  midnight: { name: 'Midnight', bg: '#110f18', card: '#1d1a27', accent: '#9db4ff', top: 'glow', shape: 'cards', round: 18, nums: 'geist', text: 'geist' },
  chalkboard: { name: 'Chalkboard', bg: '#1f2d28', card: '#293a34', accent: '#f3d36b', top: 'plain', shape: 'cards', round: 10, nums: 'fraunces', text: 'inter' },
  ember: { name: 'Ember', bg: '#1a1311', card: '#281d1a', accent: '#ff9a62', top: 'glow', shape: 'cards', round: 22, nums: 'bricolage', text: 'inter' },
  paper: { name: 'Paper', bg: '#f6f3eb', card: '#f6f3eb', accent: '#0f1210', top: 'plain', shape: 'lines', round: 0, nums: 'fraunces', text: 'inter' },
  plain: { name: 'Plain', bg: '#ffffff', card: '#ffffff', accent: '#1d4ed8', top: 'plain', shape: 'lines', round: 10, nums: 'geist', text: 'geist' },
  terminal: { name: 'Terminal', bg: '#15120c', card: '#15120c', accent: '#ffbd5c', top: 'plain', shape: 'lines', round: 0, nums: 'mono', text: 'mono' }
};
export const PALETTES = {
  bright: { name: 'Bright', c: ['#f47230', '#d99300', '#6a4ce2', '#257de0', '#00a383', '#e0568f', '#7b8794', '#008a17', '#ec4647', '#1b9fc0', '#a8556c', '#4458b8', '#9a7b4f'] },
  earthy: { name: 'Earthy', c: ['#b5432b', '#ae8330', '#5b4a6e', '#3b678c', '#2f5f49', '#6d5a9e', '#7f7565', '#6f8c3c', '#cf8143', '#4f9aa3', '#87495c', '#4c5fb0', '#a08a66'] },
  soft: { name: 'Soft', c: ['#e58a6b', '#d9ab4e', '#a08bd6', '#6fa3d8', '#5fb59c', '#dd86ad', '#93a0ad', '#84b364', '#e07b7b', '#5fb3c9', '#bd8295', '#7f8fd0', '#b79c75'] }
};
const ORDER = ['Food & drinks', 'Snacks', 'Weekend', 'Transport', 'Groceries', 'Shopping', 'Bills & utilities', 'Health', 'Fun', 'Travel', 'Family and gifts', 'Education', 'Fees and charges'];
export const BASE = { theme: 'monsoon', auto: false, night: 'midnight', size: 100, space: 'normal', layout: 'page', nav: 'bottom', add: 'right', head: 'big', wide: 'two', order: null, off: [], chart: 'ring', marks: 'icons', trends: false, trio: true, quick: true, cents: false, palette: 'bright', cats: {}, css: '' };

export const ICONS = { ba: 'Ba', rupee: 'Rupee', book: 'Book', ring: 'Ring', coins: 'Coins', cloth: 'Red cloth' };
export const PARTS = { month: 'Month', trio: 'In, out and invested', budget: 'Budget', chart: 'Spending by category', trends: 'Daily and monthly charts', entries: 'Entries' };
export const LAYOUTS = { page: ['One page', Object.keys(PARTS)], tabs: ['Separate pages', Object.keys(PARTS)], entries: ['Entries first', ['month', 'trio', 'budget', 'entries', 'chart', 'trends']], tiles: ['Tiles', ['month', 'trio', 'chart', 'budget', 'trends', 'entries']] };
const oneOf = (v, l, d) => l.includes(v) ? v : d;
// saved: what is stored. dark: whether the device is in dark mode now.
export function resolve(saved = {}, dark = false) {
  const l = { ...BASE, ...saved }, own = saved.mine?.[l.theme], night = l.auto && dark, t = THEMES[night ? l.night : l.theme] || own || THEMES.monsoon, o = { ...l, ...t };
  if (!night) for (const k of ['bg', 'card', 'accent', 'top', 'shape', 'round', 'nums', 'text']) if (saved[k] != null) o[k] = saved[k];
  for (const k of ['bg', 'card', 'accent']) o[k] = hex(o[k]) || t[k]; o.round = Math.min(32, Math.max(0, +o.round || 0)); o.size = Math.min(130, Math.max(80, +o.size || 100));
  if (o.shape === 'lines') o.card = o.bg;
  o.layout = LAYOUTS[o.layout] ? o.layout : 'page'; o.nav = oneOf(o.nav, ['bottom', 'float', 'top'], 'bottom'); o.add = oneOf(o.add, ['right', 'middle', 'left'], 'right'); o.head = oneOf(o.head, ['big', 'middle', 'small'], 'big'); o.wide = oneOf(o.wide, ['one', 'two'], 'two');
  o.icon = ICONS[o.icon] ? o.icon : 'ba';
  const usual = LAYOUTS[o.layout][1], mine = Array.isArray(o.order) ? o.order.filter((k, i, l) => PARTS[k] && l.indexOf(k) === i) : usual; o.order = [...mine, ...usual.filter(k => !mine.includes(k))]; o.off = Array.isArray(o.off) ? o.off.filter(k => PARTS[k] && k !== 'month') : []; if (o.trio === false) o.off.push('trio');
  return o;
}
export function vars(o) {
  const dark = lum(o.bg) < .22, ink = readable(mix(dark ? '#ffffff' : '#0c0f0e', o.accent, .1), o.card, 11), on = inkOn(o.accent), hero = o.top === 'block' ? o.accent : o.bg, hon = o.top === 'block' ? on : ink, f = k => `"${FONTS[k] || 'Inter'}",system-ui,sans-serif`, col = c => readable(c, o.card);
  return { '--bg': o.bg, '--card': o.card, '--ink': ink, '--soft': readable(readable(mix(ink, o.card, .38), o.card, 4.6), o.bg, 4.6), '--line': mix(o.card, ink, .12), '--edge': mix(o.card, ink, .3), '--fill': mix(o.card, ink, .06), '--accent': o.accent, '--on': on, '--act': col(o.accent),
    '--hero': hero, '--hon': hon, '--hsoft': readable(mix(hon, hero, .25), hero), '--hline': mix(hero, hon, .28), '--hfill': mix(hero, hon, .14),
    '--out': col(dark ? '#ff8a73' : '#c03a22'), '--in': col(dark ? '#6fd3a0' : '#19704a'), '--inv': col(dark ? '#8fbcf0' : '#2a5fa8'), '--r': o.round + 'px', '--r2': Math.round(o.round * .6) + 'px', '--nums': f(o.nums), '--text': f(o.text),
    '--glow': o.top === 'glow' ? mix(o.bg, o.accent, .42) : 'transparent', '--glow2': o.top === 'glow' ? mix(o.bg, mix(o.accent, '#ff5f9e', .5), .3) : 'transparent', '--gap': { tight: '.75rem', normal: '1.125rem', roomy: '1.5rem' }[o.space] || '1.125rem', '--rowh': { tight: '3.125rem', normal: '3.875rem', roomy: '4.5rem' }[o.space] || '3.875rem', '--scheme': dark ? 'dark' : 'light' };
}
export function catColor(o, c) {
  const own = hex(o.cats?.[c]), P = PALETTES[o.palette]?.c, i = ORDER.indexOf(c); let v = own;
  if (!v && o.palette === 'single') v = mix(o.accent, o.card, i < 0 ? .7 : (i % 6) * .13);
  if (!v) v = i >= 0 ? (P || PALETTES.bright.c)[i] : c === 'Other' || c === 'Unaccounted' ? mix(o.card, lum(o.card) > .22 ? '#000000' : '#ffffff', .45) : (P || PALETTES.bright.c)[[...c].reduce((t, x) => t + x.charCodeAt(0), 0) % 13];
  return own ? v : readable(v, o.card, 2.4);
}
