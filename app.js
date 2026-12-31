// Pocket Book — a second brain + memory gym.
(() => {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
const longDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, {weekday:'long', month:'long', day:'numeric'}); };
const shortDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, {month:'short', day:'numeric', year:'numeric'}); };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random() * a.length)];

const DECKS = [
  {id:'ideas', name:'Ideas', hint:'Concepts, theories, history, words'},
  {id:'quotes', name:'Quotes', hint:'Quote on the front, who said it on the back'},
  {id:'me', name:'Me', hint:'Your own life: foods, places, people, moments'},
  {id:'music', name:'Music', hint:'Song and artist on the front, first line or hook on the back'},
];
const deckName = id => (DECKS.find(d => d.id === id) || DECKS[0]).name;

/* ---------- state ---------- */
const cards = new Map(), journal = new Map(), stats = new Map(), meta = new Map();
let bk = {deck: 'all', q: '', tag: ''}, jDay = null;
let store = null, view = 'home', loaded = {cards:false, meta:false};
let settings = {newPerDay: 10};
try { Object.assign(settings, JSON.parse(localStorage.getItem('pb-settings') || '{}')); } catch (e) {}
const saveSettings = () => localStorage.setItem('pb-settings', JSON.stringify(settings));

/* ---------- local store (no account / offline-only mode) ---------- */
function localStore() {
  const K = 'pb-local-v1';
  let S = {}; try { S = JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) {}
  const L = {};
  const persist = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) { flash('This device is out of space'); } };
  const snap = c => ({ docs: Object.entries(S[c] || {}).map(([id, d]) => ({ id, data: () => d })), fromCache: false });
  const emit = c => (L[c] || []).forEach(cb => cb(snap(c)));
  const split = p => { const i = p.indexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; };
  return {
    local: true,
    watch: (c, cb) => { (L[c] = L[c] || []).push(cb); setTimeout(() => cb(snap(c)), 0); return () => {}; },
    set: async (p, d) => { const [c, id] = split(p); (S[c] = S[c] || {})[id] = JSON.parse(JSON.stringify(d)); persist(); emit(c); },
    update: async (p, d) => { const [c, id] = split(p); S[c] = S[c] || {}; S[c][id] = {...(S[c][id] || {}), ...JSON.parse(JSON.stringify(d))}; persist(); emit(c); },
    del: async p => { const [c, id] = split(p); if (S[c]) delete S[c][id]; persist(); emit(c); },
    dump: () => S,
  };
}

/* ---------- writes ---------- */
const COL = {cards:'pb_cards', journal:'pb_journal', stats:'pb_stats', meta:'pb_meta'};
function w(promise) { Promise.resolve(promise).catch(e => { console.error(e); flash(e && e.code === 'permission-denied' ? 'Sync blocked by Firebase rules (see Settings)' : 'Could not save. Try again.'); }); }
const clean = o => { const r = {...o}; delete r.id; return r; };
function saveCard(c) { c = {...c, updated: Date.now()}; cards.set(c.id, c); w(store.set(COL.cards + '/' + c.id, clean(c))); render(); return c; }
function patchCard(id, f) { const c = cards.get(id); if (!c) return; const n = {...c, ...f, updated: Date.now()}; cards.set(id, n); w(store.set(COL.cards + '/' + id, clean(n))); }
function deleteCard(id) {
  const c = cards.get(id); if (!c) return;
  const touched = [];
  cards.forEach(o => { if ((o.links || []).some(l => l.id === id)) { touched.push(o); patchCard(o.id, {links: o.links.filter(l => l.id !== id)}); } });
  cards.delete(id); w(store.del(COL.cards + '/' + id)); render();
  flash('Deleted card', () => { saveCard(c); touched.forEach(o => patchCard(o.id, {links: o.links})); render(); });
}
function saveJournal(day, f) { const n = {...(journal.get(day) || {}), ...f, updated: Date.now()}; journal.set(day, n); w(store.set(COL.journal + '/' + day, n)); markDays(); }
function logStat(drill, score, max, extra) { const id = uid(); const s = {drill, score, max, day: today(), at: Date.now(), ...(extra || {})}; stats.set(id, s); w(store.set(COL.stats + '/' + id, s)); }
function linkCards(a, b, note) {
  const A = cards.get(a), B = cards.get(b); if (!A || !B || a === b) return;
  const add = (X, other) => { const ls = (X.links || []).filter(l => l.id !== other); ls.push({id: other, note: note || ''}); return ls; };
  patchCard(a, {links: add(A, b)}); patchCard(b, {links: add(B, a)});
}
function unlinkCards(a, b) {
  const A = cards.get(a), B = cards.get(b);
  if (A) patchCard(a, {links: (A.links || []).filter(l => l.id !== b)});
  if (B) patchCard(b, {links: (B.links || []).filter(l => l.id !== a)});
}

/* ---------- toast ---------- */
let tt, undoFn;
function flash(msg, undo) { $('tmsg').textContent = msg; undoFn = undo; $('tundo').style.display = undo ? '' : 'none'; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 5000); }
$('tundo').addEventListener('click', () => { if (undoFn) undoFn(); undoFn = null; $('toast').classList.remove('on'); });

/* ---------- spaced repetition (SM-2 style) ---------- */
const isNew = c => !c.reps && !c.due;
const isDue = c => c.due && c.due <= today();
const roll = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^ h >>> 16) >>> 0) / 2 ** 32; }; // same text, same number from 0 to 1
// Cards learned together would otherwise come back together forever. The nudge is fixed per card and day, so the buttons show the real gap.
function spread(ivl, id) { if (ivl < 3) return ivl; const span = Math.max(1, Math.round(ivl * 0.15)); return ivl - Math.floor(span / 2) + Math.floor(roll(id + today()) * (span + 1)); }
function schedule(c, r) { // r: 1 again, 2 hard, 3 good, 4 easy
  let ease = c.ease || 2.5, ivl = c.ivl || 0, reps = c.reps || 0, lapses = c.lapses || 0;
  if (r === 1) { lapses += reps ? 1 : 0; reps = 0; ivl = 0; ease = Math.max(1.3, ease - 0.2); }
  else { // every answer but Forgot moves the card further out than last time, and a harder answer never waits longer than an easier one
    const hard = reps ? Math.max(ivl + 1, Math.round(ivl * 1.2)) : 1, good = reps === 0 ? 1 : reps === 1 ? Math.max(3, hard) : Math.max(hard, Math.round(ivl * ease));
    const easy = reps === 0 ? 4 : Math.max(good + 1, Math.round(Math.max(ivl, 1) * ease * 1.3));
    ivl = spread(r === 2 ? hard : r === 3 ? good : easy, c.id);
    ease = r === 2 ? Math.max(1.3, ease - 0.15) : r === 4 ? ease + 0.15 : ease; reps++;
  }
  return {ease: +ease.toFixed(2), ivl, reps, lapses, due: addDays(today(), ivl), seen: c.seen || today(), last: today()};
}
const ivlLabel = d => d === 0 ? 'tomorrow' : d === 1 ? '1 day' : d < 30 ? d + ' days' : d < 365 ? Math.round(d / 30) + ' mo' : (d / 365).toFixed(1) + ' yr';
function newToday() { let n = 0; cards.forEach(c => { if (c.seen === today()) n++; }); return n; }
let deal = Math.random(); // the shuffle: holds until a review starts, so Practice shows the card that really comes first
function reviewQueue(deck) {
  const key = new Map(); cards.forEach(c => key.set(c.id, roll(c.id + deal)));
  const mix = list => list.sort((a, b) => key.get(a.id) - key.get(b.id));
  const all = [...cards.values()].filter(c => !deck || c.deck === deck);
  const due = all.filter(c => isDue(c) && c.last !== today()); // each card counts once a day: forgotten ones wait in tryAgain()
  const room = Math.max(0, settings.newPerDay - newToday());
  const fresh = mix(all.filter(isNew));
  // mix decks in new cards so quotes and ideas both show up
  const byDeck = {}; fresh.forEach(c => (byDeck[c.deck] = byDeck[c.deck] || []).push(c));
  const mixed = []; const lists = Object.values(byDeck); let i = 0;
  while (mixed.length < room && lists.some(l => l.length)) { const l = lists[i++ % lists.length]; if (l.length) mixed.push(l.shift()); }
  return mix([...due, ...mixed]);
}
const tryAgain = () => [...cards.values()].filter(c => isDue(c) && c.last === today()); // forgotten today: an optional extra round, otherwise back tomorrow
function activeDays() {
  const days = new Set([...meta.keys()].filter(k => k.startsWith('day-')).map(k => k.slice(4))); cards.forEach(c => { if (c.last) days.add(c.last); }); stats.forEach(s => days.add(s.day)); journal.forEach((j, d) => { if (snippet(j)) days.add(d); }); F.days().concat(P.days(), H.days()).forEach(d => days.add(d));
  return days;
}
// Days you showed up, kept for good: one tiny doc per day (pb_meta/day-<date>), so the total only ever goes up.
// A card only remembers its latest review, so older days would otherwise drop out of the count.
let marking = null;
function markDays() {
  if (!loaded.meta || marking) return;
  marking = setTimeout(() => { marking = null; activeDays().forEach(d => { if (!meta.has('day-' + d)) { meta.set('day-' + d, {at: Date.now()}); w(store.set(COL.meta + '/day-' + d, {at: Date.now()})); } }); }, 0);
}

/* ---------- text helpers ---------- */
const STOP = new Set('what is was are the a an of do does did to in on and or for whats what\'s concept philosophy believe significance home translate'.split(' '));
function shortTitle(c) {
  if (c.deck === 'quotes') return c.back.split('\n')[0];
  return c.front.replace(/^(what('|’)?s|what (is|was|are|were|do|does)( the| a| an)?( concept of| philosophy of| significance of the| significance of)?)\s+/i, '')
    .replace(/\b(translate to|the home of|believe)\b/ig, '').replace(/[?:]/g, '').replace(/\s+/g, ' ').trim().replace(/^the\s+/i, '').replace(/^./, ch => ch.toUpperCase());
}
const tokens = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(t => t.length > 2 && !STOP.has(t));
const GENERIC = new Set('effect bias theory phenomenon hypothesis war wars rule state words word concept error fall age battle treaty common original world'.split(' '));
function matchScore(line, c) {
  const lt = tokens(line); if (!lt.length) return 0;
  const ct = tokens(shortTitle(c).replace(/\(.*?\)/g, ''));
  if (!ct.length) return 0;
  const hit = ct.filter(t => lt.some(x => x === t || (x.length >= 5 && t.length >= 5 && (x.startsWith(t.slice(0, 5)) || t.startsWith(x.slice(0, 5))))));
  const strong = hit.filter(t => !GENERIC.has(t));
  const ok = (hit.length >= Math.min(2, ct.length) && strong.length >= 1) || strong.some(t => t.length >= 6) || (ct.length === 1 && strong.length === 1);
  return ok ? hit.length / ct.length + strong.length * 0.01 : 0;
}
function bestMatch(line, pool, used) { let best = null, bs = 0; pool.forEach(c => { if (used.has(c.id)) return; const sc = matchScore(line, c); if (sc > bs) { bs = sc; best = c; } }); return best; }

/* ---------- sheet (modal) ---------- */
function openSheet(html, onMount) { const s = $('sheet'), k = s.querySelector('.sheet-card'); k.innerHTML = html; if (!k.querySelector('[data-act="close"]')) k.insertAdjacentHTML('afterbegin', '<button class="icon sheet-x" data-act="close" aria-label="Close">✕</button>'); s.hidden = false; k.scrollTop = 0; if (onMount) onMount(s.querySelector('.sheet-card')); }
function closeSheet() { $('sheet').hidden = true; $('sheet').querySelector('.sheet-card').innerHTML = ''; }
$('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

/* ---------- navigation ---------- */
// Three tabs, each a room with its own color. Everything else opens on top of the tab you came from.
const F = window.PBFlags, A = window.PBArt, P = window.PBDaily, H = window.PBHole, S = window.PBSky;
const TABS = {home: 'sky', practice: 'red', library: 'blue'};
const SUBS = {daily: 'sky', hole: 'sky', sky: 'sky', review: 'red', drill: 'red', shelf: 'blue', flags: 'blue', journal: 'blue', terms: 'blue'};
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const place = d => ({v: view, tab, deck: bk.deck, day: jDay, d, ...(view === 'hole' ? {dive: H.dive(), hop: 0, under: d - 1} : {})});
const fell = hop => { here = {...here, d: here.d + 1, dive: H.dive(), hop}; history.pushState(here, ''); }; // each idea down the hole is one more step for Back
let tab = 'home', here = null;
const scrolls = {};
function go(v, pop) { // pop: the browser already moved (Back button or swipe)
  const from = view, sub = !(v in TABS), wasSub = !(from in TABS);
  if (from === v) { stopTimers(); render(); window.scrollTo(0, 0); return; }
  if (!wasSub) scrolls[from] = window.scrollY;
  const swap = () => {
    view = v; if (!sub) tab = v; stopTimers();
    if (!pop) { const d = (here && here.d) || 0; const over = wasSub && v !== 'hole'; here = place(over ? d : d + 1); history[over ? 'replaceState' : 'pushState'](here, ''); if (v === 'hole') for (let i = 1; i <= H.hop(); i++) fell(i); } // the hole opens on top of whatever you were reading
    render(); window.scrollTo(0, !sub && (wasSub || pop) ? scrolls[v] || 0 : 0);
  };
  if (!document.startViewTransition || calm() || document.hidden || !loaded.cards) { swap(); return; }
  document.documentElement.dataset.move = sub ? 'open' : wasSub ? 'close' : 'room'; // rooms are entered through a doorway
  const t = document.startViewTransition(swap); t.finished.catch(() => {}); t.ready.catch(() => {});
}
// leave a drill, review or shelf and return to the tab underneath
function leave() { if (view in TABS) return; if (here && here.d > 0) history.back(); else { const v = tab; go(v); } }
history.scrollRestoration = 'manual';
window.addEventListener('popstate', e => {
  if (!store) return;
  if (!$('sheet').hidden) { closeSheet(); history.pushState(here, ''); return; } // Back closes an open card first
  const p = e.state || {v: 'home', tab: 'home', d: 0};
  let v = p.v in TABS || p.v in SUBS ? p.v : 'home'; if (v === 'drill' && !gym) v = 'practice';
  if (v === 'shelf') { bk.deck = p.deck || 'all'; bk.tag = ''; }
  if (v === 'journal') jDay = p.day || null;
  if (v === 'flags') F.enter();
  if (v === 'daily') P.enter();
  if (v === 'sky' && view !== 'hole') S.enter();
  if (v === 'hole') { if (!H.at(p.dive, p.hop)) v = 'home'; else if (view === 'hole') { here = p; H.climbed(); return; } }
  here = p; if (v in SUBS && p.tab in TABS) tab = p.tab;
  go(v, true);
});
function open(v, o = {}) { // start something fresh
  if (v === 'review') rv = null;
  if (v === 'flags') F.enter();
  if (v === 'daily') P.enter(o.part);
  if (v === 'sky') S.enter();
  if (v === 'journal') jDay = null;
  if (v === 'hole') { closeSheet(); H.enter(o.key); }
  if (v === 'shelf') bk = {deck: o.deck || 'all', q: '', tag: ''};
  go(v);
}
$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) open(b.dataset.view); });
$('back').addEventListener('click', leave);
$('back').innerHTML = A.icon('back'); $('menuBtn').innerHTML = A.icon('settings');
document.querySelectorAll('#tabs button').forEach(b => b.innerHTML = A.icon(b.dataset.view) + '<span>' + b.textContent + '</span>');
let timers = [];
function stopTimers() { timers.forEach(clearInterval); timers = []; }
function setSync(t) { const el = $('sync'); el.textContent = t; el.classList.toggle('quiet', t === 'Synced' || t === 'On this device'); }

const THEME = {sky: '#0b1024', red: '#b93a2b', blue: '#1f4688'};
function frameUp() { // colors, header and tab bar for the current view
  const sub = !(view in TABS), room = TABS[view] || SUBS[view];
  document.body.dataset.room = room; document.body.dataset.view = view; document.body.classList.toggle('sub', sub);
  document.querySelector('meta[name=theme-color]').content = THEME[room];
  document.querySelectorAll('#tabs button').forEach(b => { const on = b.dataset.view === tab; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  $('back').hidden = !sub; $('hbar').hidden = true; $('hcount').textContent = '';
  $('htitle').textContent = !sub ? '' : view === 'review' ? 'Review' : view === 'drill' ? (DRILLS.find(d => d.id === (gym || {}).id) || {}).name || '' : view === 'daily' ? 'Today\'s page' : view === 'hole' ? 'Rabbit hole' : view === 'sky' ? 'Your sky' : view === 'flags' ? 'Passport' : view === 'journal' ? 'Journal' : view === 'terms' ? 'Terms and conditions' : bk.deck === 'all' ? 'All cards' : deckName(bk.deck);
}
function headBar(done, total, text) { $('hbar').hidden = false; $('hbar').firstElementChild.style.width = (total ? Math.round(100 * done / total) : 0) + '%'; $('hcount').textContent = text || ''; }
function render() {
  if (!store) return;
  const m = $('main');
  if (!loaded.cards) { m.innerHTML = '<p class="empty">Opening your book…</p>'; return; }
  frameUp(); stopTimers(); markDays();
  if (view === 'drill' && !gym) { view = 'practice'; frameUp(); }
  if (view in TABS) { ({home: vHome, practice: vPractice, library: vLibrary})[view](m); return; }
  if (view === 'flags') { F.book(m); return; }
  if (view === 'sky') { S.view(m); return; }
  m.innerHTML = '<section class="page"></section>';
  ({review: vReview, drill: vDrill, shelf: vShelf, daily: P.view, hole: H.view, journal: vJournal, terms: vTerms})[view](m.firstElementChild);
}
// re-render from sync updates, but never while you're typing in the page
function softRender() { const a = document.activeElement; if (a && $('main').contains(a) && /TEXTAREA|INPUT|SELECT/.test(a.tagName)) return; render(); }

/* =========================== TODAY =========================== */
const PROMPTS = [
  'What did you eat today, and was it good?', 'Who did you talk to today? What about?', 'What song was stuck in your head?',
  'What made you laugh today?', 'Something you learned or noticed today.', 'Where were you at 3pm? Describe it.',
  'A small thing you liked today.', 'What did you make or work on?', 'What was the weather like and how did it make you feel?',
  'Something someone said that stuck with you.', 'A food you loved as a kid. When did you have it?', 'A place from middle or high school you can picture. What\'s there?',
  'A show, game or movie you were into at some point. What age?', 'A friend from the past. One thing you did together.', 'A smell that takes you somewhere.',
  'What did you listen to today? Any new song?', 'What would you tell yourself from a year ago?', 'One thing you want to remember about this week.',
  'A sound from your childhood home.', 'A teacher you remember and why.', 'What were you worried about today? Was it real?',
  'Something that surprised you today.', 'What did your hands do most today?', 'A conversation topic you wish you had more to say about.',
];
const promptsFor = day => { const n = [...day].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7); const out = []; let i = n; while (out.length < 3) { const p = PROMPTS[i % PROMPTS.length]; if (!out.includes(p)) out.push(p); i = (i * 1103515245 + 12345) >>> 0; } return out; };

const minutes = n => Math.max(1, Math.round(n * 0.3));
function steps() { // today's few things, in order; the first undone one is offered up front
  const q = reviewQueue().length, p = P.status(), j = journal.get(today()) || {}, out = [];
  if (p) out.push({go: 'daily', icon: 'page', done: p.done, title: p.done ? 'Today\'s page' : p.started ? 'Finish today\'s page' : 'Open today\'s page', sub: p.line, cta: p.started ? 'Continue' : 'Open', art: p.started ? '' : F.peek()});
  out.push({go: 'review', icon: 'cards', done: !q, title: q ? 'Review ' + q + ' card' + (q === 1 ? '' : 's') : 'Cards reviewed', sub: q ? 'About ' + minutes(q) + ' min' : tryAgain().length ? 'The ones you forgot come back tomorrow' : 'Nothing due until tomorrow', cta: 'Start'});
  const d = todaysDrill();
  out.push({drill: d.id, icon: d.id, done: [...stats.values()].some(s => s.day === today()), title: d.name, sub: d.sub, cta: 'Try it'});
  const wrote = !!(j.text || (j.answers && Object.values(j.answers).some(Boolean)));
  out.push({go: 'journal', icon: 'pen', done: wrote, title: 'Write today down', sub: wrote ? 'Saved. Future you says thanks.' : promptsFor(today())[0], cta: 'Write'});
  return out;
}
const dayTally = days => days.size ? days.size + (days.size === 1 ? ' day' : ' days') + ' so far' : ''; // a total, never a streak: missing a day costs nothing
function todayHtml() {
  const list = steps(), next = list.find(x => !x.done), days = activeDays(), tally = dayTally(days);
  const to = x => x.drill ? `data-drill="${x.drill}"` : `data-go="${x.go}"`;
  const week = [6, 5, 4, 3, 2, 1, 0].map(k => { const d = addDays(today(), -k); const [y, mo, da] = d.split('-').map(Number); return `<i class="${days.has(d) ? 'on' : ''} ${k ? '' : 'now'}"><span>${new Date(y, mo - 1, da).toLocaleDateString(undefined, {weekday: 'narrow'})}</span></i>`; }).join('');
  const old = [...journal.entries()].filter(([d, x]) => d <= addDays(today(), -7) && snippet(x));
  const memory = old.length ? old[Math.floor(Date.now() / 864e5) % old.length] : null;
  return `<div class="day-head"><h2>${esc(longDate(today()))}</h2>${tally ? `<b class="tally">${tally}</b>` : ''}</div>
  ${next ? `<button class="next ${next.art ? 'has-art' : ''}" ${to(next)}>${next.art ? `<span class="next-art">${next.art}</span>` : `<span class="next-icon">${A.icon(next.icon)}</span>`}<span class="next-text"><b>${esc(next.title)}</b><small>${esc(next.sub)}</small></span><span class="pill">${next.cta}</span></button>`
    : `<div class="next all-done"><span class="next-icon">${A.icon('check')}</span><span class="next-text"><b>That's today done</b><small>Come back tomorrow for a new page.</small></span></div>`}
  <div class="steps">${list.filter(x => x !== next).map(x => `<button class="step ${x.done ? 'done' : ''}" ${to(x)}><span class="step-icon">${A.icon(x.done ? 'check' : x.icon)}</span><span><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></span></button>`).join('')}</div>
  <div class="week" role="img" aria-label="Days you showed up this week">${week}</div>
  ${memory ? `<button class="memory" data-act="open-day" data-day="${memory[0]}"><small>You wrote this on ${esc(shortDate(memory[0]))}</small><span>${esc(snippet(memory[1]))}</span></button>` : ''}
  ${H.door()}`;
}
/* =========================== HOME =========================== */
let homePlayed = false;
function dailyPick() {
  try { const d = JSON.parse(localStorage.getItem('pb-daily') || 'null'); if (d && d.day === today() && cards.has(d.id)) return cards.get(d.id); } catch (e) {}
  if (!meta.get('seed') && cards.size < 20) return null; // wait until the book is filled
  const c = dailyPick0(); if (c) try { localStorage.setItem('pb-daily', JSON.stringify({day: today(), id: c.id})); } catch (e) {}
  return c;
}
function dailyPick0() {
  const all = [...cards.values()].sort((a, b) => a.id < b.id ? -1 : 1);
  const ideas = all.filter(c => c.deck === 'ideas'), quotes = all.filter(c => c.deck === 'quotes');
  const n = [...today()].reduce((a, c) => (a * 37 + c.charCodeAt(0)) >>> 0, 11);
  const useQuote = quotes.length && (!ideas.length || n % 2 === 1);
  const list = useQuote ? quotes : ideas; if (!list.length) return null;
  return list[n % list.length];
}
function firstSentence(t) { const one = t.split('\n')[0]; const m = one.match(/^(.{40,220}?[.!?;:])(\s|$)/); const s = m ? m[1] : one; return s.length > 230 ? s.slice(0, 220).replace(/\s+\S*$/, '') + '…' : s; }
function vHome(m) {
  const idea = P.lead(), c = idea ? {id: 'new-' + idea.id, deck: 'ideas', front: idea.title, back: idea.hook} : P.status() || !loaded.meta ? dailyPick() : null; // the new idea or tonight's dinner, or one from the book once they run out
  const cur = m.querySelector('.home'), page = $('todayPage');
  if (cur && page && cur.dataset.card === (c ? c.id : '')) { page.innerHTML = todayHtml(); cur.querySelector('.sky-door').outerHTML = S.door(); S.home(); return; } // sync updates shouldn't restart the welcome
  let seen = null; try { seen = localStorage.getItem('pb-welcomed'); } catch (e) {}
  const play = !homePlayed && !!c && !calm() && seen !== today(); // the full welcome plays once a day
  if (c) { homePlayed = true; try { localStorage.setItem('pb-welcomed', today()); } catch (e) {} }
  const late = !!document.getElementById('intro');
  const q = c && c.deck === 'quotes', title = c && (idea ? idea.title : shortTitle(c)), long = c && (q ? c.front.length > 110 : title.length > 26);
  m.innerHTML = `<section class="home ${play ? 'play' : 'still'} ${late ? 'late' : ''}" data-card="${c ? c.id : ''}">
    <div class="scene" aria-hidden="true"><img src="home.jpg" alt=""><div class="twinkle"></div><canvas id="homeSky"></canvas></div>
    <h1 class="welcome">WELCOME LEARNER</h1>
    ${c ? `<button class="daily ${q ? 'is-quote' : ''} ${long ? 'long' : ''}" ${idea ? `data-go="daily" data-part="${idea.part}"` : `data-act="view" data-id="${c.id}"`}>
      ${q ? `<span class="d-title">${esc(c.front)}</span><span class="d-body">${esc(c.back.split('\n')[0])}</span>`
          : `<span class="d-title">${esc(title)}</span><span class="d-body">${esc(idea ? idea.hook : firstSentence(c.back))}</span>`}
    </button>` : ''}
    ${S.door()}
  </section><section class="page ${play ? 'play' : ''} ${late ? 'late' : ''}" id="todayPage">${todayHtml()}</section>`;
  S.home();
  setTimeout(F.preload, late ? 3000 : 600);
}
function snippet(j) { const parts = []; if (j.answers) Object.entries(j.answers).forEach(([q, a]) => { if (a) parts.push(a); }); if (j.text) parts.push(j.text); const s = parts.join(' · '); return s.length > 280 ? s.slice(0, 280) + '…' : s; }

/* =========================== REVIEW =========================== */
let rv = null; // {queue, i, shown, attempt, done, deck}
function startReview(deck) { const qq = reviewQueue(deck); rv = {queue: qq.map(c => c.id), i: 0, shown: false, attempt: '', done: 0, total: qq.length, deck}; deal = Math.random(); }
const againBtn = plain => { const n = tryAgain().length; return n ? `<button class="btn wide ${plain ? 'plain' : ''}" data-act="try-again">Try the ${n === 1 ? 'one' : n} you forgot again</button>` : ''; };
const cramChips = () => DECKS.filter(d => [...cards.values()].some(c => c.deck === d.id)).map(d => `<button class="chip big" data-act="cram" data-deck="${d.id}">${d.name}</button>`).join('');
const askFor = c => c.deck === 'quotes' ? 'Who said it? Where is it from?' : c.deck === 'music' ? 'How does it go? First line, hook, beat…' : c.deck === 'me' ? 'Picture it. What comes back?' : 'Explain it like you would in a conversation.';
function vReview(m) {
  if (!rv) startReview(null);
  const id = rv.queue[rv.i]; const c = id && cards.get(id);
  if (!c) {
    if (rv.done) headBar(1, 1);
    m.innerHTML = `<div class="finish"><span class="finish-star">✦</span><h1>${rv.done ? `${rv.done} card${rv.done === 1 ? '' : 's'} reviewed` : 'Nothing due right now'}</h1>
    <p class="muted">Cards come back right before you'd forget them. That spacing is what makes them stick.</p></div>
    ${rv.lit ? `<button class="btn wide" data-go="sky">See your ${rv.lit === 1 ? 'new star' : rv.lit + ' new stars'}</button>` : ''}
    <button class="btn wide ${rv.lit ? 'plain' : ''}" data-act="leave">Done</button>
    ${tryAgain().length ? `${againBtn(true)}<p class="small muted">Only if you feel like it. Otherwise ${tryAgain().length === 1 ? 'it comes' : 'they come'} back tomorrow.</p>` : ''}
    <h2>Keep going with one deck</h2>
    <div class="row">${cramChips()}</div>`;
    return;
  }
  const left = rv.queue.length - rv.i;
  const q = c.deck === 'quotes';
  const prompt = askFor(c);
  const preview = [1, 2, 3, 4].map(r => ivlLabel(schedule(c, r).ivl));
  headBar(rv.done, Math.max(rv.total, rv.done + left), left + ' left');
  const art = A.forCard(c);
  m.innerHTML = `
  <article class="card ${q ? 'quote' : ''} ${rv.flip ? 'flip' : ''} ${rv.shown ? 'shown' : ''}">
    <div class="tags"><span class="chip deck-${c.deck}">${esc(deckName(c.deck))}</span>${isNew(c) ? '<span class="chip new">new</span>' : ''}${(c.tags || []).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>
    <div class="front ${c.front.length > 120 ? 'long' : ''}">${esc(c.front)}</div>
    ${rv.shown ? `${rv.attempt.trim() ? `<div class="attempt"><b>You said</b>${esc(rv.attempt)}</div>` : ''}
      ${art ? `<div class="card-art">${art}</div>` : ''}
      <div class="back">${esc(c.back)}</div>
      ${c.where ? `<div class="where"><b>Where it comes up</b>${esc(c.where)}</div>` : ''}
      ${linksHtml(c, true)}
      <p class="small muted card-tools"><button class="link" data-act="edit" data-id="${c.id}">Edit card</button><button class="link" data-act="add-where" data-id="${c.id}">Add where it comes up</button></p>` : ''}
  </article>
  <div class="dock">${rv.shown ? `<div class="rate">
      <button class="r1" data-rate="1">Forgot<small>${preview[0]}</small></button>
      <button class="r2" data-rate="2">Hard<small>${preview[1]}</small></button>
      <button class="r3" data-rate="3">Got it<small>${preview[2]}</small></button>
      <button class="r4" data-rate="4">Easy<small>${preview[3]}</small></button>
    </div>` : `<label class="f" for="attempt">${prompt}</label>
    <textarea id="attempt" placeholder="Type it, or just say it out loud. Guessing counts.">${esc(rv.attempt)}</textarea>
    <button class="btn wide" data-act="reveal">Show answer <kbd>space</kbd></button>`}</div>`;
  rv.flip = false;
  const ta = $('attempt'); if (ta) { ta.addEventListener('input', () => { rv.attempt = ta.value; }); }
}
function linksHtml(c, compact) {
  const ls = (c.links || []).map(l => ({...l, c: cards.get(l.id)})).filter(l => l.c);
  if (!ls.length) return compact ? '' : '<p class="muted small">No links yet. Linking ideas is what makes them pop up mid-conversation.</p>';
  return `<div class="links" style="margin-top:10px"><b>Connected to</b><div class="list" style="margin-top:4px">${ls.map(l => `<button class="item" data-act="view" data-id="${l.id}"><div class="t">${esc(shortTitle(l.c))}</div>${l.note ? `<div class="s">${esc(l.note)}</div>` : ''}</button>`).join('')}</div></div>`;
}
function rate(r) {
  const id = rv.queue[rv.i]; const c = cards.get(id); if (!c) return;
  patchCard(id, schedule(c, r));
  if (!S.learned(c) && S.learned(cards.get(id))) rv.lit = (rv.lit || 0) + 1;
  rv.done++; rv.i++; rv.shown = false; rv.attempt = '';
  render(); window.scrollTo(0, 0);
}

/* =========================== GYM =========================== */
const WORDS = 'anchor apple arrow balloon banana barrel basket beach bell bicycle blanket bottle bridge broom bucket butterfly cactus camera candle castle cat chain chair cheese chimney clock cloud coin comb crown cup curtain desk diamond dolphin door dragon drum eagle egg elephant envelope feather fence flag flute fork fountain frog garden ghost giraffe glove guitar hammer harp hat helmet honey horse igloo island jacket jar kettle key kite ladder lamp lemon lighthouse lion lock magnet map mask mirror monkey moon mountain mushroom needle nest notebook ocean octopus orange owl paint pancake parrot peach pencil piano pillow pineapple pirate pizza planet pumpkin puzzle queen rabbit radio rainbow ring robot rocket rope saddle sandwich scarf scissors shark shell ship shoe skateboard snake snowman sock spider spoon stamp star statue sun sword table taco teapot tent tiger tooth torch tower tractor train treasure trumpet tunnel umbrella vase violin volcano wagon wallet whale whistle window wizard wolf zebra'.split(' ');
const TOPICS = ['money', 'relationships', 'school', 'social media', 'music', 'work', 'sports', 'food', 'politics', 'family', 'technology', 'religion', 'friendship', 'the news', 'video games', 'movies', 'travel', 'getting older', 'fame', 'making art', 'decisions', 'arguments', 'luck', 'habits', 'the future'];
let gym = null;
const DRILLS = [
  {id:'free', name:'Free recall', sub:'Name as many Pocket Book ideas as you can, no cues. 90 sec.'},
  {id:'topic', name:'Conversation hooks', sub:'Get a random topic. What from your book fits it?'},
  {id:'monty', name:'Mozzie mode', sub:'Quote ↔ who said it, Mozzie style.'},
  {id:'chain', name:'Word chain', sub:'Memorize 10 words with a story. Builds encoding skill.'},
  {id:'yesterday', name:'Yesterday replay', sub:'Rebuild yesterday from memory, then check your journal.'},
  {id:'bridge', name:'Bridge two ideas', sub:'Connect two random cards. Links = more ways back in.'},
  {id:'song', name:'Song recall', sub:'Hum the hook before you hit play.'},
];
function scoresFor(id) { return [...stats.values()].filter(s => s.drill === id).sort((a, b) => a.at - b.at); }
function bars(id) { const s = scoresFor(id).slice(-20); if (s.length < 2) return ''; const mx = Math.max(...s.map(x => x.max ? x.score / x.max : x.score), 1); return `<p class="bars-cap">Your last ${s.length} scores</p><div class="bars">${s.map(x => `<i style="height:${Math.max(5, Math.round(100 * (x.max ? x.score / x.max : x.score) / mx))}%"></i>`).join('')}</div>`; }
// a different drill each day, skipping ones with nothing to work on yet
function todaysDrill() {
  const has = d => [...cards.values()].some(c => c.deck === d);
  const list = DRILLS.filter(d => d.id === 'song' ? has('music') : d.id === 'monty' ? has('quotes') : d.id === 'yesterday' ? journal.has(addDays(today(), -1)) : true);
  return list[Math.floor(Date.parse(today()) / 864e5) % list.length];
}
function startDrill(id) { gym = {id, step: 0}; const o = opener();
  if (id === 'topic') gym.topic = o.topic;
  if (id === 'bridge' && o.pair) gym.pair = o.pair.map(c => c.id);
  if (id === 'song' && o.song) { gym.song = o.song.id; gym.shown = false; }
  if (id === 'monty' && o.quote) gym.lead = o.quote.id;
  if (id === 'chain') gym.words = shuffle(WORDS).slice(0, 10); if (view === 'drill') { render(); window.scrollTo(0, 0); } else go('drill'); }
// what each drill opens with today. Practice shows it, and tapping the drill starts with exactly that.
function opener() {
  const n = Math.floor(Date.parse(today()) / 864e5), daily = list => list[n % list.length];
  const of = deck => [...cards.values()].filter(c => c.deck === deck).sort((a, b) => a.id < b.id ? -1 : 1);
  const ideas = of('ideas').filter(c => shortTitle(c).length < 24), a = ideas.length > 1 ? daily(ideas) : null;
  return {topic: daily(TOPICS), quote: daily(of('quotes')), song: daily(of('music')), pair: a ? [a, ideas[(ideas.indexOf(a) + 1 + n % (ideas.length - 1)) % ideas.length]] : null};
}
function taste(id, o) {
  switch (id) {
    case 'free': return cards.size ? [...cards.values()].filter(c => c.deck === 'ideas').length + ' ideas in there. How many come out?' : 'Add some ideas to play';
    case 'topic': return 'Someone brings up ' + o.topic + '…';
    case 'monty': return o.quote ? o.quote.front.replace(/^[“"]|[”"]$/g, '').split(/\s+/).slice(0, 5).join(' ').replace(/[,.;:]$/, '') + '…' : 'Add a quote to play';
    case 'chain': return 'anchor, piano, giraffe…';
    case 'yesterday': return longDate(addDays(today(), -1)).split(',')[0] + ', from the moment you woke up';
    case 'bridge': return o.pair ? shortTitle(o.pair[0]) + ' and ' + shortTitle(o.pair[1]) : 'Two ideas, one link';
    case 'song': return o.song ? o.song.front : 'Add a song to play';
  }
}
function vPractice(m) {
  const q = reviewQueue(), c = q[0], pickd = todaysDrill(), first = opener();
  const best = d => { const s = scoresFor(d.id), last = s[s.length - 1]; return last ? `<em>last ${last.max ? last.score + '/' + last.max : last.score}</em>` : ''; };
  m.innerHTML = `<section class="room"><h1>Practice</h1>
    ${c ? `<button class="stack" data-go="review"><span class="stack-card"><span class="chip deck-${c.deck}">${esc(deckName(c.deck))}</span><span class="stack-q ${c.front.length > 80 ? 'long' : ''}">${esc(c.front)}</span><span class="pill">Start</span></span></button>
      <p class="stack-note"><b>${q.length} card${q.length === 1 ? '' : 's'} ready</b> About ${minutes(q.length)} min</p>`
    : `<div class="stack idle"><span class="stack-card"><span class="stack-q">All caught up.</span><span class="small muted">Your next cards come back right before you'd forget them. Want more now?</span>${againBtn()}<span class="row">${cramChips()}</span></span></div>`}
  </section>
  <section class="page"><h2>Memory gym</h2>
    <button class="next drill-pick" data-drill="${pickd.id}"><span class="next-icon">${A.icon(pickd.id)}</span><span class="next-text"><b>${pickd.name}</b><small>${pickd.sub}</small></span><span class="pill">Today's drill</span></button>
    <div class="drills">${DRILLS.filter(d => d !== pickd).map(d => `<button class="drill" data-drill="${d.id}"><b>${d.name}${best(d)}</b><span class="taste">${esc(taste(d.id, first))}</span><small>${d.sub}</small></button>`).join('')}</div>
    <details class="why"><summary>Why these work</summary>
    <p><b>Retrieval practice.</b> Trying to recall, even failing, strengthens the path back to a memory far more than re-reading.</p>
    <p><b>Links.</b> Every connection you make is another cue that can trigger the idea in a conversation.</p>
    <p><b>Encoding strategies.</b> Stories and images, like the word chain, make new things stick, and the skill carries over.</p></details>
  </section>`;
}
function countdown(sec, el, done) { if (!gym.end) gym.end = Date.now() + sec * 1000; let t; const tick = () => { t = Math.max(0, Math.round((gym.end - Date.now()) / 1000)); if (el) el.textContent = Math.floor(t / 60) + ':' + pad(t % 60); if (t <= 0) { stopTimers(); gym.end = 0; done(); } }; tick(); timers.push(setInterval(tick, 1000)); }
function vDrill(m) { ({free: gFree, topic: gTopic, monty: gMonty, chain: gChain, yesterday: gYesterday, bridge: gBridge, song: gSong}[gym.id])(m); }
// --- free recall
function gFree(m) {
  const pool = [...cards.values()].filter(c => c.deck === 'ideas');
  if (gym.step === 0) {
    m.innerHTML = `<p>You'll get 90 seconds. Type every idea from your Pocket Book you can think of, one per line. Concepts, events, words, anything. Don't worry about spelling.</p>
    <p class="muted small">Tip: walk through categories in your head (philosophy, psychology, history, words, places).</p>
    <button class="btn wide" data-act="free-start">Start</button>${bars('free')}`;
  } else if (gym.step === 1) {
    m.innerHTML = `<div class="timer" id="clock"></div><textarea id="freeTa" style="min-height:240px" placeholder="Occam's razor\nTulip mania\n…">${esc(gym.text || '')}</textarea><button class="btn wide" style="margin-top:10px" data-act="free-done">I'm done</button>`;
    const ta = $('freeTa'); ta.focus(); ta.addEventListener('input', () => gym.text = ta.value);
    countdown(90, $('clock'), () => { gym.step = 2; render(); });
  } else {
    const lines = (gym.text || '').split('\n').map(s => s.trim()).filter(Boolean);
    const hits = new Set(); const unmatched = [];
    lines.forEach(l => { const c = bestMatch(l, pool, hits); if (c) hits.add(c.id); else unmatched.push(l); });
    if (!gym.logged) { gym.logged = 1; logStat('free', hits.size, pool.length); }
    const missed = shuffle(pool.filter(c => !hits.has(c.id))).slice(0, 6);
    m.innerHTML = `<h1>${hits.size} idea${hits.size === 1 ? '' : 's'} recalled</h1><p class="muted">out of ${pool.length} in your book, with zero cues. That's the number to grow.</p>${bars('free')}
    ${hits.size ? `<h2>You got</h2><div>${[...hits].map(id => `<span class="chip deck-ideas">${esc(shortTitle(cards.get(id)))}</span>`).join('')}</div>` : ''}
    ${unmatched.length ? `<h2>Didn't match a card</h2><p class="small muted">Maybe a spelling thing, or something worth adding.</p><div>${unmatched.map(u => `<button class="chip" data-act="new-from" data-text="${esc(u)}">+ ${esc(u)}</button>`).join('')}</div>` : ''}
    <h2>A few you didn't name</h2><p class="small muted">Read these once. They'll come easier next time.</p><div class="list">${missed.map(c => `<button class="item" data-act="view" data-id="${c.id}"><div class="t">${esc(shortTitle(c))}</div><div class="s">${esc(c.back.split('\n')[0])}</div></button>`).join('')}</div>
    <button class="btn wide" style="margin-top:14px" data-act="gym-home">Done</button>`;
  }
}
// --- topic hooks
function gTopic(m) {
  if (!gym.topic) gym.topic = pick(TOPICS);
  if (gym.step === 0) {
    m.innerHTML = `<p>Someone brings up:</p><div class="box hl"><div class="front" style="text-align:center">${esc(gym.topic)}</div></div>
    <p>What ideas or quotes from your book could you bring into that conversation? Type them, and a line on how they'd fit. 2 minutes.</p>
    <div class="timer" id="clock"></div><textarea id="topTa" style="min-height:160px" placeholder="Confirmation bias: people only follow accounts that agree with them…">${esc(gym.text || '')}</textarea>
    <div class="row" style="margin-top:10px"><button class="btn grow" data-act="topic-done">Check</button><button class="btn plain" data-act="topic-new">New topic</button></div>`;
    const ta = $('topTa'); ta.addEventListener('input', () => gym.text = ta.value);
    countdown(120, $('clock'), () => { gym.step = 1; render(); });
  } else {
    const pool = [...cards.values()].filter(c => c.deck === 'ideas' || c.deck === 'quotes');
    const lines = (gym.text || '').split('\n').map(s => s.trim()).filter(Boolean);
    const found = [], used = new Set(); lines.forEach(l => { const c = bestMatch(l.split(/[:\-–—]/)[0], pool, used); if (c) { used.add(c.id); found.push({c, l}); } });
    if (!gym.logged) { gym.logged = 1; logStat('topic', lines.length, 0, {topic: gym.topic}); }
    const tw = tokens(gym.topic);
    const tagged = pool.filter(c => c.where && tokens(c.where).some(t => tw.includes(t)));
    m.innerHTML = `<h1>${lines.length} hook${lines.length === 1 ? '' : 's'} for "${esc(gym.topic)}"</h1>
    ${found.length ? `<p>Save these so the card remembers where it fits. Next time "${esc(gym.topic)}" comes up, it's one more cue.</p><div class="list">${found.map((f, i) => `<div class="box" style="margin:0"><b>${esc(shortTitle(f.c))}</b><p class="small muted" style="margin:4px 0 8px">${esc(f.l)}</p><button class="btn sm ghost" data-act="save-hook" data-id="${f.c.id}" data-i="${i}">Add to "where it comes up"</button></div>`).join('')}</div>` : '<p class="muted">None matched a card exactly, but the thinking still counts.</p>'}
    ${tagged.length ? `<h2>Cards you've tied to this before</h2><div>${tagged.map(c => `<span class="chip">${esc(shortTitle(c))}</span>`).join('')}</div>` : ''}
    <div class="row" style="margin-top:14px"><button class="btn grow" data-act="topic-new">Another topic</button><button class="btn plain" data-act="gym-home">Done</button></div>`;
    gym.found = found;
  }
}
// --- monty mode
function gMonty(m) {
  const qs = [...cards.values()].filter(c => c.deck === 'quotes');
  if (!qs.length) { m.innerHTML = `<p class="empty">Add some quotes to the Quotes deck first.</p>`; return; }
  if (!gym.round) { gym.round = shuffle(qs).sort((a, b) => (b.id === gym.lead) - (a.id === gym.lead)).slice(0, Math.min(8, qs.length)).map(c => ({id: c.id, dir: c.id === gym.lead || Math.random() < .5 ? 'who' : 'what'})); gym.i = 0; gym.score = 0; gym.shown = false; }
  const r = gym.round[gym.i];
  if (!r) {
    if (!gym.logged) { gym.logged = 1; logStat('monty', gym.score, gym.round.length); }
    m.innerHTML = `<h1>${gym.score} / ${gym.round.length}</h1><p class="muted">Mozzie would be proud. Or at least suspicious.</p>${bars('monty')}<div class="row" style="margin-top:12px"><button class="btn grow" data-act="monty-again">Again</button><button class="btn plain" data-act="gym-home">Done</button></div>`; return;
  }
  headBar(gym.i, gym.round.length, (gym.i + 1) + ' of ' + gym.round.length);
  const c = cards.get(r.id); const who = c.back.split('\n')[0];
  m.innerHTML = `  <div class="box quote">${r.dir === 'who' ? `<p class="small muted">Who said it?</p><div class="front">${esc(c.front)}</div>` : `<p class="small muted">Give a quote from…</p><div class="front" style="font-style:normal">${esc(who)}</div>`}
  ${gym.shown ? `<hr><div class="back">${r.dir === 'who' ? '— ' + esc(c.back) : esc(c.front)}</div>
    <div class="row" style="margin-top:12px"><button class="btn grow" style="background:var(--good)" data-act="monty-mark" data-ok="1">Nailed it</button><button class="btn grow" style="background:var(--bad)" data-act="monty-mark" data-ok="0">Missed</button></div>`
  : `<p class="small muted" style="margin-top:10px">Say it out loud, like you're dropping it in conversation.</p><button class="btn wide" data-act="monty-show">Reveal</button>`}</div>`;
}
// --- word chain
function gChain(m) {
  if (gym.step === 0) {
    m.innerHTML = `<p>You'll see 10 words for 60 seconds. Link them into one weird, vivid story in order (the <i>anchor</i> sinks onto a <i>piano</i> that a <i>giraffe</i> is playing…). Strange and visual beats logical.</p><p>Then a 20 second distraction, then you write down as many as you can.</p><button class="btn wide" data-act="chain-start">Start</button>${bars('chain')}`;
  } else if (gym.step === 1) {
    m.innerHTML = `<div class="timer" id="clock"></div><div class="words">${gym.words.map((x, i) => `<div>${i + 1}. ${esc(x)}</div>`).join('')}</div><button class="btn wide plain" data-act="chain-skip">I've got my story</button>`;
    countdown(60, $('clock'), () => { gym.step = 2; render(); });
  } else if (gym.step === 2) {
    const n = 100 + Math.floor(Math.random() * 300);
    m.innerHTML = `<h1>Distraction</h1><p>Count backwards by 7 from <b>${n}</b>, out loud or in your head.</p><div class="timer" id="clock"></div>`;
    countdown(20, $('clock'), () => { gym.step = 3; render(); });
  } else if (gym.step === 3) {
    m.innerHTML = `<h1>Write them down</h1><p class="muted">Replay your story. Any order is fine.</p><textarea id="chainTa" style="min-height:200px">${esc(gym.text || '')}</textarea><button class="btn wide" style="margin-top:10px" data-act="chain-check">Check</button>`;
    const ta = $('chainTa'); ta.focus(); ta.addEventListener('input', () => gym.text = ta.value);
  } else {
    const got = new Set(tokens(gym.text || '').map(t => t.replace(/s$/, '')));
    const res = gym.words.map(x => ({x, ok: got.has(x.replace(/s$/, ''))}));
    const score = res.filter(r => r.ok).length;
    if (!gym.logged) { gym.logged = 1; logStat('chain', score, 10); }
    m.innerHTML = `<h1>${score} / 10</h1><p class="muted">${score >= 9 ? 'That story did its job.' : score >= 6 ? 'Solid. Make the images weirder and bigger next time.' : 'Keep at it. The story method takes a few rounds to click.'}</p><div class="words">${res.map(r => `<div class="${r.ok ? 'hit' : 'miss'}">${esc(r.x)}</div>`).join('')}</div>${bars('chain')}<div class="row" style="margin-top:12px"><button class="btn grow" data-act="chain-again">Again</button><button class="btn plain" data-act="gym-home">Done</button></div>`;
  }
}
// --- yesterday replay
function gYesterday(m) {
  const y = addDays(today(), -1); const yj = journal.get(y);
  if (gym.step === 0) {
    m.innerHTML = `<p class="muted">${esc(longDate(y))}</p>
    <p>Walk through yesterday from waking up to going to sleep. Write anything that comes back, one thing per line:</p>
    <ul class="small muted" style="margin-top:0"><li>What you ate, and where</li><li>Who you talked to, and one thing they said</li><li>What you listened to or watched</li><li>One moment you could picture: where were you, what did it look like?</li></ul>
    <textarea id="yTa" style="min-height:220px">${esc(gym.text || '')}</textarea><button class="btn wide" style="margin-top:10px" data-act="y-done">Done, show me my journal</button>`;
    const ta = $('yTa'); ta.addEventListener('input', () => gym.text = ta.value);
  } else {
    const lines = (gym.text || '').split('\n').filter(s => s.trim()).length;
    if (!gym.logged) { gym.logged = 1; logStat('yesterday', lines, 0); saveJournal(today(), {recall: gym.text || ''}); }
    m.innerHTML = `<h1>${lines} thing${lines === 1 ? '' : 's'} recalled</h1>${bars('yesterday')}
    <h2>What you wrote yesterday</h2>${yj ? `<div class="box" style="white-space:pre-wrap">${esc(fullEntry(yj))}</div><p class="small muted">Anything you'd forgotten? Seeing it again now (after trying) is what makes it stick.</p>` : `<div class="box muted">No journal entry for yesterday. Write in the Journal tonight, and this drill gets a lot better tomorrow.</div>`}
    <button class="btn wide" data-act="gym-home">Done</button>`;
  }
}
function fullEntry(j) { const p = []; if (j.answers) Object.entries(j.answers).forEach(([q, a]) => { if (a) p.push(q + '\n' + a); }); if (j.text) p.push(j.text); return p.join('\n\n'); }
// --- bridge
function gBridge(m) {
  const pool = [...cards.values()].filter(c => c.deck === 'ideas' || c.deck === 'quotes');
  if (pool.length < 2) { m.innerHTML = `<p class="empty">Add a couple more cards first.</p>`; return; }
  if (!gym.pair) gym.pair = shuffle(pool).slice(0, 2).map(c => c.id);
  const [a, b] = gym.pair.map(id => cards.get(id));
  m.innerHTML = `<p class="muted">How are these connected? Or when could both come up in the same conversation? Any link counts, even a silly one.</p>
  ${[a, b].map(c => `<div class="box ${c.deck === 'quotes' ? 'quote' : ''}"><div class="front" style="font-size:19px">${esc(c.deck === 'quotes' ? c.front : shortTitle(c))}</div><details class="small" style="margin-top:6px"><summary class="muted">peek</summary><div class="back">${esc(c.back)}</div></details></div>`).join('<div style="text-align:center;font-size:22px">⇅</div>')}
  <textarea id="brTa" placeholder="Both are about…">${esc(gym.text || '')}</textarea>
  <div class="row" style="margin-top:10px"><button class="btn grow" data-act="bridge-save">Save link</button><button class="btn plain" data-act="bridge-skip">New pair</button></div>${bars('bridge')}`;
  const ta = $('brTa'); ta.addEventListener('input', () => gym.text = ta.value);
}
// --- songs
function gSong(m) {
  const songs = [...cards.values()].filter(c => c.deck === 'music');
  if (!songs.length) {
    m.innerHTML = `<p>Add songs you love to the Music deck: <b>song – artist</b> on the front, the <b>first line or hook</b> on the back.</p><p class="muted small">Then before you play a song, come here (or just do it in your head): try to hum the opening or say the first line. Even missing helps, because the attempt builds the path.</p><button class="btn wide" data-act="new-card" data-deck="music">Add a song</button>`; return;
  }
  if (!gym.song) { gym.song = pick(songs).id; gym.shown = false; }
  const c = cards.get(gym.song);
  m.innerHTML = `<div class="box"><div class="front">${esc(c.front)}</div>
  ${gym.shown ? `<hr><div class="back">${esc(c.back)}</div><div class="row" style="margin-top:12px"><button class="btn grow" style="background:var(--good)" data-act="song-mark" data-ok="1">Got it</button><button class="btn grow" style="background:var(--warn)" data-act="song-mark" data-ok="0.5">Partly</button><button class="btn grow" style="background:var(--bad)" data-act="song-mark" data-ok="0">Blank</button></div>`
  : `<p class="muted small" style="margin-top:8px">Hum the intro. Say the first line. What's the beat like? What's the hook? Give it 20 seconds before you look.</p><button class="btn wide" data-act="song-show">Check</button>`}</div>
  <p class="small muted">Best version: do this right before you press play on the real song.</p>`;
}

/* =========================== BOOK (library) =========================== */
function cardList(list) {
  return list.length ? list.map(c => `<button class="item" data-act="view" data-id="${c.id}">${A.forCard(c) ? `<span class="thumb">${A.forCard(c)}</span>` : ''}<span class="t">${esc(c.deck === 'quotes' ? c.front : shortTitle(c))}</span><span class="s">${esc(c.deck === 'quotes' ? c.back.split('\n')[0] : c.back.replace(/\n/g, ' '))}</span></button>`).join('') : `<p class="empty">${cards.size ? 'Nothing matches.' : 'No cards yet.'}</p>`;
}
function findCards() {
  const q = bk.q.trim().toLowerCase();
  return [...cards.values()].filter(c => (bk.deck === 'all' || c.deck === bk.deck) && (!bk.tag || (c.tags || []).includes(bk.tag)) && (!q || (c.front + ' ' + c.back + ' ' + (c.where || '') + ' ' + (c.tags || []).join(' ')).toLowerCase().includes(q)))
    .sort((a, b) => (a.deck > b.deck ? 1 : a.deck < b.deck ? -1 : (a.order ?? a.created ?? 0) - (b.order ?? b.created ?? 0)));
}
const searchBox = ph => `<label class="search">${A.icon('search')}<input type="search" id="bkq" placeholder="${ph}" aria-label="${ph}" value="${esc(bk.q)}"></label>`;
function vLibrary(m) {
  bk.deck = 'all'; bk.tag = '';
  const counts = {}; cards.forEach(c => counts[c.deck] = (counts[c.deck] || 0) + 1);
  const f = F.status(), entries = [...journal.values()].filter(j => snippet(j)).length;
  const n = (x, one, many) => x ? x + ' ' + (x === 1 ? one : many) : 'Empty so far';
  const books = [...DECKS.map(d => A.cover(d.id, d.name, n(counts[d.id], 'card', 'cards'), `data-shelf="${d.id}"`)),
    A.cover('flags', 'Passport', f ? F.lit() + ' of ' + f.total + ' lit' : '', 'data-go="flags"'), A.cover('journal', 'Journal', n(entries, 'day', 'days'), 'data-go="journal"')].join('');
  m.innerHTML = `<section class="room"><div class="room-head"><h1>Library</h1><button class="btn light" data-act="new-card" data-deck="ideas">${A.icon('plus')}Add</button></div>
    ${searchBox('Search ' + cards.size + ' cards')}<div class="gallery">${A.gallery(cards, today())}</div></section>
  <section class="page"><div id="shelves"><h2>Your books</h2><div class="tomes">${books}</div><button class="btn plain wide" data-shelf="all">See all ${cards.size} cards</button></div><div class="list" id="found" hidden></div></section>`;
  const paint = () => { const on = !!bk.q.trim(); m.classList.toggle('searching', on); $('shelves').hidden = on; $('found').hidden = !on; if (on) $('found').innerHTML = cardList(findCards()); };
  $('bkq').addEventListener('input', e => { bk.q = e.target.value; paint(); }); paint();
}
function vShelf(m) {
  const tags = [...new Set([...cards.values()].filter(c => bk.deck === 'all' || c.deck === bk.deck).flatMap(c => c.tags || []))].sort();
  const list = findCards();
  m.innerHTML = `<div class="row shelf-head">${searchBox('Search')}<button class="btn round" data-act="new-card" data-deck="${bk.deck === 'all' ? 'ideas' : bk.deck}" aria-label="Add a card">${A.icon('plus')}</button></div>
  ${tags.length ? `<div class="tagbar">${tags.map(t => `<button class="chip big ${bk.tag === t ? 'on' : ''}" data-tag-f="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
  <div class="list" id="found">${cardList(list)}</div>`;
  $('hcount').textContent = cards.size ? list.length : '';
  $('bkq').addEventListener('input', e => { bk.q = e.target.value; const l = findCards(); $('found').innerHTML = cardList(l); $('hcount').textContent = l.length; });
  const on = m.querySelector('.tagbar .on'); if (on) on.scrollIntoView({block: 'nearest', inline: 'center'});
}
function viewCard(id) {
  const c = cards.get(id); if (!c) return;
  const sched = c.due ? `Next review ${c.due <= today() ? 'today' : shortDate(c.due)} · seen ${c.reps || 0}× in a row` : 'New, not reviewed yet';
  const art = A.forCard(c);
  openSheet(`${art ? `<div class="sheet-art">${art}</div>` : ''}<div class="row sheet-top"><span class="chip deck-${c.deck}">${esc(deckName(c.deck))}</span>${(c.tags || []).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>
  <div class="${c.deck === 'quotes' ? 'quote' : ''}"><div class="front ${c.front.length > 120 ? 'long' : ''}">${esc(c.front)}</div><div class="back">${esc(c.back)}</div></div>
  ${c.where ? `<div class="where"><b>Where it comes up</b>${esc(c.where)}</div>` : ''}
  ${linksHtml(c, false)}
  ${view === 'hole' ? '' : H.from(c)}
  <p class="small muted" style="margin-top:14px">${esc(sched)}</p>
  <div class="row" style="margin-top:8px"><button class="btn sm" data-act="edit" data-id="${c.id}">Edit</button><button class="btn sm plain" data-act="link-pick" data-id="${c.id}">Link to another</button><button class="btn sm quiet-bad" data-act="del" data-id="${c.id}">Delete</button></div>`);
}
function editCard(id, deck, preset) {
  const c = id ? cards.get(id) : {deck: deck || 'ideas', front: preset || '', back: '', where: '', tags: []};
  const help = {ideas: ['Term or question', 'What it means'], quotes: ['The quote', 'Who said it (and where from)'], me: ['A question about your life (e.g. "Favorite lunch in 8th grade?")', 'The answer, plus any detail you can add'], music: ['Song – Artist', 'First line, hook, or how the intro goes']};
  const h = help[c.deck] || help.ideas;
  openSheet(`<div class="row"><h2 class="grow" style="margin:0">${id ? 'Edit card' : 'New card'}</h2><button class="icon" data-act="close">✕</button></div>
  <form id="cardForm">
  <label class="f">Deck</label><select name="deck">${DECKS.map(d => `<option value="${d.id}" ${d.id === c.deck ? 'selected' : ''}>${d.name} (${esc(d.hint)})</option>`).join('')}</select>
  <label class="f">${esc(h[0])}</label><textarea name="front" required style="min-height:60px">${esc(c.front)}</textarea>
  <label class="f">${esc(h[1])}</label><textarea name="back" style="min-height:110px">${esc(c.back)}</textarea>
  <label class="f">Where would this come up in conversation? <span style="font-weight:400">(optional, but this is the magic part)</span></label><textarea name="where" style="min-height:60px" placeholder="When someone's overthinking a breakup; conspiracy theories; debugging…">${esc(c.where || '')}</textarea>
  <label class="f">Tags, comma separated</label><input type="text" name="tags" value="${esc((c.tags || []).join(', '))}" placeholder="Psychology, Music">
  <button class="btn wide" style="margin-top:14px">${id ? 'Save' : 'Add to the book'}</button></form>`, el => {
    const f = el.querySelector('#cardForm');
    f.deck.addEventListener('change', () => { if (!id) { closeSheet(); editCard(null, f.deck.value, f.front.value); } });
    f.addEventListener('submit', e => { e.preventDefault();
      const data = {deck: f.deck.value, front: f.front.value.trim(), back: f.back.value.trim(), where: f.where.value.trim(), tags: f.tags.value.split(',').map(s => s.trim()).filter(Boolean)};
      if (!data.front) return;
      if (id) { patchCard(id, data); closeSheet(); viewCard(id); render(); }
      else { const n = saveCard({id: uid(), ...data, links: [], created: Date.now(), order: Date.now()}); closeSheet(); flash('Added. It will show up in Review.'); if (tab === 'library') viewCard(n.id); }
    });
    if (!id) setTimeout(() => f.front.focus(), 50);
  });
}
function linkPicker(id, q = '') {
  const c = cards.get(id);
  const ql = q.toLowerCase();
  const opts = [...cards.values()].filter(o => o.id !== id && !(c.links || []).some(l => l.id === o.id) && (!ql || (o.front + ' ' + o.back).toLowerCase().includes(ql))).slice(0, 30);
  openSheet(`<div class="row"><h2 class="grow" style="margin:0">Link "${esc(shortTitle(c))}" to…</h2><button class="icon" data-act="close">✕</button></div>
  <input type="search" id="lq" placeholder="Search" value="${esc(q)}" style="margin:10px 0">
  <label class="f">How are they connected? (optional)</label><input type="text" id="lnote" placeholder="Both are about…">
  <div class="list" style="margin-top:10px">${opts.map(o => `<button class="item" data-act="link-do" data-a="${id}" data-b="${o.id}"><div class="t">${esc(o.deck === 'quotes' ? o.front : shortTitle(o))}</div></button>`).join('') || '<p class="muted">No matches.</p>'}</div>`, el => {
    const inp = el.querySelector('#lq'); const note = el.querySelector('#lnote');
    inp.addEventListener('input', () => { const n = note.value; linkPicker(id, inp.value); const ni = $('lq'); ni.focus(); ni.setSelectionRange(ni.value.length, ni.value.length); $('lnote').value = n; });
  });
}

/* =========================== JOURNAL =========================== */
function vJournal(m) {
  const day = jDay || today(); const j = journal.get(day) || {}; const ps = (j.answers && Object.keys(j.answers).length) ? Object.keys(j.answers) : promptsFor(day);
  const days = [...journal.keys()].sort().reverse().filter(d => d !== day).slice(0, 30);
  m.innerHTML = `<div class="row"><h1 class="grow">${day === today() ? 'Today' : esc(shortDate(day))}</h1>${day !== today() ? '<button class="btn sm plain" data-act="j-today">Back to today</button>' : ''}</div>
  <p class="muted">${esc(longDate(day))}. Short is fine. You're leaving cues for future you.</p>
  <form id="jForm">${ps.map((p, i) => `<label class="f">${esc(p)}</label><textarea name="a${i}" style="min-height:60px">${esc((j.answers || {})[p] || '')}</textarea>${(j.answers || {})[p] ? `<button type="button" class="link small" data-act="j-card" data-q="${esc(p)}">Make this a Me card</button>` : ''}`).join('')}
  <label class="f">Anything else</label><textarea name="text" style="min-height:120px">${esc(j.text || '')}</textarea>
  ${j.recall ? `<label class="f">Your yesterday replay</label><div class="box small" style="white-space:pre-wrap;margin-top:0">${esc(j.recall)}</div>` : ''}
  <button class="btn wide" style="margin-top:12px">Save</button></form>
  ${days.length ? `<h2>Past days</h2><div class="list">${days.map(d => `<button class="item" data-act="open-day" data-day="${d}"><div class="t">${esc(shortDate(d))}</div><div class="s">${esc(snippet(journal.get(d)))}</div></button>`).join('')}</div>` : ''}`;
  const f = $('jForm');
  const collect = () => { const answers = {}; ps.forEach((p, i) => answers[p] = f['a' + i].value.trim()); return {answers, text: f.text.value.trim()}; };
  let t; f.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { saveJournal(day, collect()); setSync('Saved'); }, 800); });
  f.addEventListener('submit', e => { e.preventDefault(); clearTimeout(t); saveJournal(day, collect()); flash('Saved'); render(); });
}

/* =========================== TERMS =========================== */
// Opened from the bottom of Settings. One doc per script: pb_meta/script-<id> = {title, text, created, updated}.
// The writing itself lives only in the account, never in this code.
const scripts = () => [...meta].filter(([k]) => k.startsWith('script-')).map(([k, d]) => ({...d, id: k.slice(7)})).sort((a, b) => (b.created || 0) - (a.created || 0));
const putScript = (id, d) => { meta.set('script-' + id, d); w(store.set(COL.meta + '/script-' + id, d)); };
const scriptTitle = x => x.title || x.text.split('\n')[0].slice(0, 80);
function vTerms(m) {
  const list = scripts();
  m.innerHTML = `<div class="row"><h1 class="grow">Scripts</h1><button class="btn" data-act="script-edit">${A.icon('plus')}New</button></div>
  <div class="list">${list.map(x => `<button class="item" data-act="script" data-id="${esc(x.id)}"><span class="t">${esc(scriptTitle(x))}</span><span class="s">${esc(x.text.replace(/\s+/g, ' '))}</span></button>`).join('') || '<p class="empty">No scripts yet.</p>'}</div>`;
}
function viewScript(id) {
  const x = meta.get('script-' + id); if (!x) return;
  openSheet(`<div class="row sheet-top"><h2 style="margin:0">${esc(scriptTitle(x))}</h2></div>
  <div class="script">${esc(x.text).replace(/\*([^*\n]+)\*/g, '<em>$1</em>')}</div>
  <div class="row" style="margin-top:20px"><button class="btn sm" data-act="script-edit" data-id="${esc(id)}">Edit</button><button class="btn sm plain" data-act="script-copy" data-id="${esc(id)}">Copy</button><button class="btn sm quiet-bad" data-act="script-del" data-id="${esc(id)}">Delete</button></div>`);
}
function editScript(id) { // saves as you type, so tapping outside never loses a draft
  const old = id && meta.get('script-' + id), x = old || {title: '', text: '', created: Date.now()}; id = id || uid();
  openSheet(`<div class="row sheet-top"><h2 style="margin:0">${old ? 'Edit script' : 'New script'}</h2></div>
  <form id="scriptForm"><label class="f" for="sTitle">Title</label><input type="text" id="sTitle" name="title" value="${esc(x.title)}">
  <label class="f" for="sText">Script</label><textarea id="sText" name="text" required style="min-height:46vh">${esc(x.text)}</textarea>
  <button class="btn wide" style="margin-top:14px">Done</button></form>`, el => {
    const f = el.querySelector('#scriptForm'), title = f.elements.title, text = f.elements.text;
    let t; const save = () => { clearTimeout(t); if (!text.value.trim()) return; putScript(id, {...x, title: title.value.trim(), text: text.value.trim(), updated: Date.now()}); if (view === 'terms') render(); };
    f.addEventListener('input', () => { clearTimeout(t); t = setTimeout(save, 600); });
    f.addEventListener('submit', e => { e.preventDefault(); if (!text.value.trim()) return; save(); closeSheet(); flash('Saved'); });
  });
}

/* =========================== settings / import / export =========================== */
function openMenu() {
  const cloud = store && !store.local;
  openSheet(`<div class="row"><h2 class="grow" style="margin:0">Settings</h2><button class="icon" data-act="close">✕</button></div>
  <div class="box"><b>${cloud ? 'Syncing as ' + esc(window.PB_USER && window.PB_USER.email || '') : 'Saved on this device only'}</b>
  <p class="small muted" style="margin:4px 0 8px">${cloud ? 'Works offline. Changes sync when you\'re back online.' : 'Sign in to sync between your phone and laptop.'}</p>
  ${cloud ? '<button class="btn sm plain" data-act="signout">Sign out</button>' : (window.PBFB ? '<button class="btn sm" data-act="to-login">Sign in to sync</button>' : '')}</div>
  <div class="box" id="lockBox" hidden><b id="lockTitle"></b><p class="small muted" style="margin:4px 0 8px" id="lockSub"></p><button class="btn sm" id="lockBtn"></button></div>
  <label class="f">New cards per day</label><input type="number" id="npd" min="0" max="100" value="${settings.newPerDay}">
  <details class="why"><summary>Import from Quizlet</summary>
  <p class="small muted">In Quizlet open the set, ⋯ → Export. Set "Between term and definition" to <b>Custom: ||</b> and "Between rows" to <b>Custom: ##</b> (so multi-line answers survive), copy, and paste here.</p>
  <select id="impDeck">${DECKS.map(d => `<option value="${d.id}">Into ${d.name}</option>`).join('')}</select>
  <textarea id="impText" style="margin-top:8px" placeholder="term||definition##term||definition"></textarea>
  <div class="row" style="margin-top:6px"><input type="text" id="impSep" value="||" style="width:80px" aria-label="Between term and definition"><input type="text" id="impRow" value="##" style="width:80px" aria-label="Between rows"><input type="text" id="impTag" placeholder="Tag (optional)" class="grow" style="width:auto"></div>
  <button class="btn wide" style="margin-top:8px" data-act="import">Import</button></details>
  <details class="why"><summary>Backup</summary><p class="small muted">Saves every card, journal entry, score, flag, dilemma and dinner to a file.</p><button class="btn sm plain" data-act="export">Download everything</button></details>
  ${window.PB_RULES_BLOCKED ? rulesHelp() : ''}
  <p class="small muted" style="margin-top:20px">Your data lives in your own Firebase, next to MAP.</p>
  <button class="link small" data-act="terms">Terms and conditions</button>`, el => {
    lockSettings(el);
    el.querySelector('#npd').addEventListener('change', e => { settings.newPerDay = Math.max(0, Math.min(100, +e.target.value || 0)); saveSettings(); render(); });
  });
}
async function lockSettings(el) {
  const L = window.PBLock; if (!L || !(await L.available())) return;
  const box = el.querySelector('#lockBox'); if (!box) return;
  const paint = () => { const on = L.isOn();
    el.querySelector('#lockTitle').textContent = on ? L.NAME + ' lock is on' : 'Lock with ' + L.NAME;
    el.querySelector('#lockSub').textContent = on ? 'Pocket Book asks for ' + L.NAME + ' when you open it on this device, and after 5 minutes away.' : 'Ask for ' + L.NAME + ' whenever Pocket Book opens on this device. Set it up once on each device.';
    const b = el.querySelector('#lockBtn'); b.textContent = on ? 'Turn off' : 'Turn on'; b.className = on ? 'btn sm plain' : 'btn sm'; };
  paint(); box.hidden = false;
  el.querySelector('#lockBtn').addEventListener('click', async () => {
    try { if (L.isOn()) { if (await L.disable()) flash('Lock turned off'); } else if (await L.enable()) flash('Done. Pocket Book will ask for ' + L.NAME + ' when you open it.'); }
    catch (e) { if (!e || e.name !== 'NotAllowedError') flash('Couldn\'t set up the lock: ' + (e && e.name || e)); }
    paint();
  });
}
function rulesHelp() { return `<h2>Sync is blocked</h2><p class="small">Your Firestore rules don't allow Pocket Book's collections yet. In the Firebase console → Firestore → Rules, make sure you have:</p><pre class="box small" style="white-space:pre-wrap">match /users/{uid}/{doc=**} {\n  allow read, write: if request.auth != null && request.auth.uid == uid;\n}</pre>`; }
function doImport(el) {
  const text = el.querySelector('#impText').value; const sep = el.querySelector('#impSep').value || '\t'; const rowSep = el.querySelector('#impRow').value || '\n';
  const deck = el.querySelector('#impDeck').value; const tag = el.querySelector('#impTag').value.trim();
  const rows = text.split(rowSep.replace(/\\n/g, '\n').replace(/\\t/g, '\t')).map(r => r.trim()).filter(Boolean);
  const have = new Set([...cards.values()].map(c => c.front.trim().toLowerCase()));
  let n = 0, skip = 0; const base = Date.now();
  rows.forEach((r, i) => { const k = r.indexOf(sep.replace(/\\t/g, '\t')); if (k < 0) { skip++; return; } const front = r.slice(0, k).trim(), back = r.slice(k + sep.length).trim(); if (!front) return;
    if (have.has(front.toLowerCase())) { skip++; return; } have.add(front.toLowerCase());
    saveCard({id: uid(), deck, front, back, where: '', tags: tag ? [tag] : [], links: [], created: base + i, order: base + i}); n++; });
  flash(`Imported ${n} card${n === 1 ? '' : 's'}${skip ? `, skipped ${skip} (already in the book or no separator)` : ''}`);
  if (n) closeSheet();
}
function doExport() {
  const data = {exported: new Date().toISOString(), cards: [...cards.values()], journal: Object.fromEntries(journal), stats: [...stats.values()], flags: Object.fromEntries([...meta].filter(([k]) => k.startsWith('flag-')).map(([k, v]) => [k.slice(5), v])), ideas: P.export().ideas, dilemmas: P.export().dilemmas, guests: P.export().guests, rabbitHoles: H.export(), scripts: scripts(), days: [...activeDays()].sort()};
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], {type: 'application/json'})); a.download = 'pocket-book-' + today() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$('menuBtn').addEventListener('click', openMenu);

/* =========================== events =========================== */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act],[data-go],[data-shelf],[data-rate],[data-drill],[data-tag-f]'); if (!t) return;
  if (t.dataset.go) { open(t.dataset.go, {part: t.dataset.part, key: t.dataset.key}); return; }
  if (t.dataset.shelf) { open('shelf', {deck: t.dataset.shelf}); return; }
  if (t.dataset.rate) { rate(+t.dataset.rate); return; }
  if (t.dataset.drill) { startDrill(t.dataset.drill); return; }
  if (t.dataset.tagF) { bk.tag = bk.tag === t.dataset.tagF ? '' : t.dataset.tagF; render(); return; }
  const a = t.dataset.act, id = t.dataset.id;
  switch (a) {
    case 'close': closeSheet(); break;
    case 'leave': leave(); break;
    case 'open-day': jDay = t.dataset.day; go('journal'); break;
    case 'j-today': jDay = null; render(); break;
    case 'j-card': { const day = jDay || today(); const ans = ((journal.get(day) || {}).answers || {})[t.dataset.q]; editCard(null, 'me', t.dataset.q.replace(/today/i, 'on ' + shortDate(day))); setTimeout(() => { const f = $('cardForm'); if (f) f.back.value = ans || ''; }, 60); break; }
    case 'reveal': revealCard(); break;
    case 'try-again': { const ids = shuffle(tryAgain()).map(c => c.id); rv = {queue: ids, i: 0, shown: false, attempt: '', done: 0, total: ids.length}; go('review'); break; }
    case 'cram': { const ids = shuffle([...cards.values()].filter(c => c.deck === t.dataset.deck)).slice(0, 15).map(c => c.id); rv = {queue: ids, i: 0, shown: false, attempt: '', done: 0, total: ids.length}; go('review'); break; }
    case 'edit': closeSheet(); editCard(id); break;
    case 'add-where': closeSheet(); editCard(id); setTimeout(() => { const f = $('cardForm'); if (f) f.where.focus(); }, 80); break;
    case 'view': viewCard(id); break;
    case 'new-card': editCard(null, t.dataset.deck); break;
    case 'new-from': editCard(null, 'ideas', t.dataset.text); break;
    case 'del': closeSheet(); deleteCard(id); break;
    case 'link-pick': linkPicker(id); break;
    case 'link-do': { const note = ($('lnote') || {}).value || ''; linkCards(t.dataset.a, t.dataset.b, note.trim()); closeSheet(); viewCard(t.dataset.a); flash('Linked'); break; }
    case 'gym-home': stopTimers(); leave(); break;
    case 'free-start': gym.step = 1; gym.text = ''; render(); break;
    case 'free-done': stopTimers(); gym.end = 0; gym.step = 2; render(); break;
    case 'topic-done': stopTimers(); gym.end = 0; gym.step = 1; render(); break;
    case 'topic-new': stopTimers(); gym = {id: 'topic', step: 0}; render(); break;
    case 'save-hook': { const f = gym.found[+t.dataset.i]; const c = cards.get(id); const add = gym.topic + ': ' + f.l.replace(/^[^:\-–—]*[:\-–—]\s*/, ''); patchCard(id, {where: (c.where ? c.where + '\n' : '') + add}); t.textContent = 'Saved ✓'; t.disabled = true; break; }
    case 'monty-show': gym.shown = true; render(); break;
    case 'monty-mark': if (t.dataset.ok === '1') gym.score++; gym.i++; gym.shown = false; render(); break;
    case 'monty-again': gym = {id: 'monty', step: 0}; render(); break;
    case 'chain-start': gym.step = 1; render(); break;
    case 'chain-skip': stopTimers(); gym.end = 0; gym.step = 2; render(); break;
    case 'chain-check': gym.step = 4; render(); break;
    case 'chain-again': gym = {id: 'chain', step: 0, words: shuffle(WORDS).slice(0, 10)}; gym.step = 1; render(); break;
    case 'y-done': gym.step = 1; render(); break;
    case 'bridge-save': { const note = (gym.text || '').trim(); if (!note) { flash('Write the connection first'); break; } linkCards(gym.pair[0], gym.pair[1], note); logStat('bridge', 1, 0); flash('Linked. Both cards now point to each other.'); gym = {id: 'bridge', step: 0}; render(); break; }
    case 'bridge-skip': gym = {id: 'bridge', step: 0}; render(); break;
    case 'song-show': gym.shown = true; render(); break;
    case 'song-mark': { const ok = +t.dataset.ok; logStat('song', ok, 1); const c = cards.get(gym.song); if (c) patchCard(c.id, schedule(c, ok === 1 ? 3 : ok ? 2 : 1)); gym = {id: 'song', step: 0}; render(); break; }
    case 'signout': window.PBFB.signOut().then(() => { localStorage.removeItem('pb-mode'); location.reload(); }); break;
    case 'to-login': localStorage.removeItem('pb-mode'); location.reload(); break;
    case 'import': doImport($('sheet')); break;
    case 'export': doExport(); break;
    case 'terms': closeSheet(); go('terms'); break;
    case 'script': viewScript(id); break;
    case 'script-edit': editScript(id); break;
    case 'script-copy': { const x = meta.get('script-' + id); if (x) navigator.clipboard.writeText(x.text).then(() => flash('Copied'), () => flash('Couldn\'t copy. Select the text instead.')); break; }
    case 'script-del': { const x = meta.get('script-' + id); if (!x) break; closeSheet(); meta.delete('script-' + id); w(store.del(COL.meta + '/script-' + id)); render(); flash('Deleted', () => { putScript(id, x); render(); }); break; }
  }
});
function revealCard() { const ta = $('attempt'); if (ta) rv.attempt = ta.value; rv.shown = true; rv.flip = true; render(); window.scrollTo(0, 0); }
document.addEventListener('keydown', e => {
  if (view !== 'review' || !rv || !$('sheet').hidden) return;
  const typing = /TEXTAREA|INPUT/.test((document.activeElement || {}).tagName);
  if (!rv.shown && ((e.key === ' ' && !typing) || (e.key === 'Enter' && (e.metaKey || e.ctrlKey)))) { e.preventDefault(); revealCard(); }
  else if (rv.shown && !typing && /^[1-4]$/.test(e.key)) rate(+e.key);
});

/* =========================== boot =========================== */
function loginScreen() {
  const m = $('main'); setSync('');
  $('tabs').hidden = true; $('menuBtn').hidden = true;
  m.innerHTML = `<section class="home still"><div class="scene" aria-hidden="true"><img src="home.jpg" alt=""><div class="twinkle"></div></div><h1 class="welcome">WELCOME LEARNER</h1></section><section class="page login"><h2>Open your book</h2><p class="muted">Sign in with the same account you use for MAP to sync between your phone and laptop.</p>
  <form id="lf"><input type="email" name="e" placeholder="Email" autocomplete="username" required style="margin-top:12px"><input type="password" name="p" placeholder="Password (6+ characters)" autocomplete="current-password" required minlength="6" style="margin-top:10px">
  <button class="btn wide" style="margin-top:12px">Sign in</button>
  <div class="row" style="margin-top:8px;justify-content:space-between"><button type="button" class="link" name="up">Create account</button><button type="button" class="link" name="fg">Forgot password?</button></div>
  <p class="err" id="lerr"></p></form>
  <p class="small muted" style="margin-top:24px">Or <button class="link" id="localBtn">use it on this device only</button> without an account.</p></section>`;
  const f = $('lf'), err = $('lerr');
  const msg = e => ({'auth/invalid-credential': 'Wrong email or password.', 'auth/email-already-in-use': 'That email already has an account. Sign in instead.', 'auth/weak-password': 'Use at least 6 characters.', 'auth/network-request-failed': 'You need internet to sign in the first time.', 'auth/too-many-requests': 'Too many tries. Wait a minute.'})[e.code] || 'Something went wrong: ' + (e.code || e.message);
  const run = fn => { err.textContent = ''; fn().catch(e => err.textContent = msg(e)); };
  f.addEventListener('submit', e => { e.preventDefault(); run(() => window.PBFB.signIn(f.e.value.trim(), f.p.value)); });
  f.up.addEventListener('click', () => { if (f.reportValidity()) run(() => window.PBFB.signUp(f.e.value.trim(), f.p.value)); });
  f.fg.addEventListener('click', () => { if (!f.e.value) { err.textContent = 'Type your email first.'; return; } run(() => window.PBFB.reset(f.e.value.trim()).then(() => { err.style.color = 'var(--good)'; err.textContent = 'Check your email for a reset link.'; })); });
  $('localBtn').addEventListener('click', () => { localStorage.setItem('pb-mode', 'local'); start(localStore()); });
}
function start(s) {
  store = s; $('tabs').hidden = $('menuBtn').hidden = false; here = place(0); history.replaceState(here, ''); render();
  setSync(s.local ? 'On this device' : 'Syncing…');
  let seedChecked = false, metaLoaded = false, flagSig = null;
  const onErr = e => { console.error(e); if (e && e.code === 'permission-denied') { window.PB_RULES_BLOCKED = true; setSync('Sync blocked'); flash('Sync is blocked by your Firebase rules. Open Settings for the fix.'); loaded.cards = loaded.meta = true; render(); } else setSync('Offline'); };
  s.watch(COL.cards, snap => {
    cards.clear(); snap.docs.forEach(d => cards.set(d.id, {id: d.id, ...d.data()}));
    if (!snap.fromCache || snap.docs.length) loaded.cards = true;
    if (!snap.fromCache && !s.local) setSync('Synced');
    if (loaded.cards && !seedChecked && metaLoaded) { seedChecked = true; maybeSeed(); }
    softRender();
  }, onErr);
  s.watch(COL.meta, snap => { meta.clear(); snap.docs.forEach(d => meta.set(d.id, d.data())); if (!snap.fromCache || snap.docs.length) metaLoaded = true; if (loaded.cards && !seedChecked && metaLoaded) { seedChecked = true; maybeSeed(); }
    const sig = JSON.stringify([...meta].filter(([k]) => /^(flag|day|idea|dil|hole|script)-|^page$/.test(k)).sort()), first = metaLoaded && !loaded.meta; loaded.meta = metaLoaded;
    if (first || sig !== flagSig) { flagSig = sig; F.refresh(); if (['home', 'library', 'flags', 'daily', 'sky', 'terms'].includes(view)) softRender(); }
  }, onErr);
  s.watch(COL.journal, snap => { journal.clear(); snap.docs.forEach(d => journal.set(d.id, d.data())); if (view === 'home') softRender(); }, () => {});
  s.watch(COL.stats, snap => { stats.clear(); snap.docs.forEach(d => stats.set(d.id, d.data())); if (view === 'home') softRender(); }, () => {});
  setTimeout(() => { if (!loaded.cards) { loaded.cards = true; render(); } }, 6000);
}
function maybeSeed() {
  if (meta.get('seed') || !window.PB_SEED) return;
  const have = new Set([...cards.values()].map(c => c.front.trim().toLowerCase()));
  const base = Date.now();
  window.PB_SEED.forEach(c => { if (!have.has(c.front.trim().toLowerCase())) { const n = {...c, links: [], created: base + (c.order || 0)}; cards.set(n.id, n); w(store.set(COL.cards + '/' + n.id, clean(n))); } });
  meta.set('seed', {v: 1, at: base}); w(store.set(COL.meta + '/seed', {v: 1, at: base}));
  flash('Loaded your Quizlet cards into the book');
  render();
}

F.init({meta, ready: () => loaded.meta, render: () => { if (view === 'flags' || view === 'daily') render(); else if (view === 'home') softRender(); }, today, addDays, esc, shuffle, openSheet,
  save: (id, d) => { d = {...d, updated: Date.now()}; meta.set(id, d); w(store.set(COL.meta + '/' + id, d)); }});

P.init({cards, meta, ready: () => loaded.meta && (meta.has('seed') || cards.size >= 20 || !!window.PB_RULES_BLOCKED), render: () => { if (view === 'daily') render(); }, today, addDays, shortDate, esc, openSheet, flash, schedule, saveCard, patchCard, shortTitle, askFor, deckName, leave, closeSheet,
  dropCard: id => { cards.delete(id); w(store.del(COL.cards + '/' + id)); },
  save: (id, d) => { d = {...d, updated: Date.now()}; meta.set(id, d); w(store.set(COL.meta + '/' + id, d)); }});

H.init({cards, meta, ready: () => loaded.meta, render, today, addDays, esc, flash, shortTitle, saveCard, linkCards, unlinkCards, fell, calm,
  out: () => history.go(here.under - here.d), // all the way out, back to whatever the hole opened on
  swap: () => { here = {...here, dive: H.dive(), hop: 0}; history.replaceState(here, ''); },
  dropCard: id => { cards.delete(id); w(store.del(COL.cards + '/' + id)); },
  save: (id, d) => { d = {...d, updated: Date.now()}; meta.set(id, d); w(store.set(COL.meta + '/' + id, d)); }});

S.init({cards, ready: () => loaded.meta, esc, shortTitle, firstSentence});

if (localStorage.getItem('pb-mode') === 'local' || !window.PBFB) start(localStore());
else {
  $('main').innerHTML = '<p class="empty">Opening your book…</p>';
  let started = false;
  window.PBFB.onUser(u => {
    if (u && !started) { started = true; window.PB_USER = u; start(window.PBFB.store(u.uid)); }
    else if (!u && !started) loginScreen();
  });
}
})();
