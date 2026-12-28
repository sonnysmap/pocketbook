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
function w(promise) { Promise.resolve(promise).catch(e => { console.error(e); flash(e && e.code === 'permission-denied' ? 'Sync blocked by Firebase rules (see ⋯ menu)' : 'Could not save. Try again.'); }); }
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
function saveJournal(day, f) { const n = {...(journal.get(day) || {}), ...f, updated: Date.now()}; journal.set(day, n); w(store.set(COL.journal + '/' + day, n)); }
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
function schedule(c, r) { // r: 1 again, 2 hard, 3 good, 4 easy
  let ease = c.ease || 2.5, ivl = c.ivl || 0, reps = c.reps || 0, lapses = c.lapses || 0;
  if (r === 1) { lapses += reps ? 1 : 0; reps = 0; ivl = 0; ease = Math.max(1.3, ease - 0.2); }
  else if (r === 2) { ivl = Math.max(1, Math.round((ivl || 1) * 1.2)); ease = Math.max(1.3, ease - 0.15); reps++; }
  else if (r === 3) { ivl = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(ivl * ease); reps++; }
  else { ivl = reps === 0 ? 4 : Math.round(Math.max(ivl, 1) * ease * 1.3); ease += 0.15; reps++; }
  return {ease: +ease.toFixed(2), ivl, reps, lapses, due: addDays(today(), ivl), seen: c.seen || today(), last: today()};
}
const ivlLabel = d => d === 0 ? 'again today' : d === 1 ? '1 day' : d < 30 ? d + ' days' : d < 365 ? Math.round(d / 30) + ' mo' : (d / 365).toFixed(1) + ' yr';
function newToday() { let n = 0; cards.forEach(c => { if (c.seen === today()) n++; }); return n; }
function reviewQueue(deck) {
  const all = [...cards.values()].filter(c => !deck || c.deck === deck);
  const due = all.filter(isDue).sort((a, b) => a.due < b.due ? -1 : 1);
  const room = Math.max(0, settings.newPerDay - newToday());
  const fresh = all.filter(isNew).sort((a, b) => (a.order ?? a.created ?? 0) - (b.order ?? b.created ?? 0));
  // mix decks in new cards so quotes and ideas both show up
  const byDeck = {}; fresh.forEach(c => (byDeck[c.deck] = byDeck[c.deck] || []).push(c));
  const mixed = []; const lists = Object.values(byDeck); let i = 0;
  while (mixed.length < room && lists.some(l => l.length)) { const l = lists[i++ % lists.length]; if (l.length) mixed.push(l.shift()); }
  return [...due, ...mixed];
}
function streak() {
  const days = new Set(); cards.forEach(c => { if (c.last) days.add(c.last); }); stats.forEach(s => days.add(s.day)); journal.forEach((j, d) => { if (j.text || j.answers) days.add(d); }); F.days().forEach(d => days.add(d));
  let n = 0, d = today(); if (!days.has(d)) d = addDays(d, -1);
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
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
function openSheet(html, onMount) { const s = $('sheet'); s.querySelector('.sheet-card').innerHTML = html; s.hidden = false; if (onMount) onMount(s.querySelector('.sheet-card')); }
function closeSheet() { $('sheet').hidden = true; $('sheet').querySelector('.sheet-card').innerHTML = ''; }
$('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

/* ---------- navigation ---------- */
const F = window.PBFlags;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let walking = null;
function go(v) {
  const moved = v !== view;
  view = v; stopTimers(); document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  const m = $('main');
  if (!moved || calm() || !loaded.cards) { render(); window.scrollTo(0, 0); return; }
  // walk through the doorway into the next room
  clearTimeout(walking); m.classList.remove('enter'); m.classList.add('leave');
  walking = setTimeout(() => { m.classList.remove('leave'); render(); window.scrollTo(0, 0); void m.offsetWidth; m.classList.add('enter'); walking = setTimeout(() => m.classList.remove('enter'), 700); }, 170);
}
$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { if (b.dataset.view === 'review') rv = null; if (b.dataset.view === 'gym') gym = null; if (b.dataset.view === 'flags') F.enter(); go(b.dataset.view); } });
let timers = [];
function stopTimers() { timers.forEach(clearInterval); timers = []; }

function render() {
  if (!store) return;
  const m = $('main');
  if (!loaded.cards) { m.innerHTML = '<p class="empty">Opening your book…</p>'; return; }
  document.body.classList.toggle('on-home', view === 'home');
  const f = {home: vHome, today: vToday, review: vReview, gym: vGym, book: vBook, journal: vJournal, flags: F.view}[view] || vToday;
  stopTimers();
  f(m);
  const root = view !== 'gym' || !gym;
  const quiz = view === 'flags' && F.quizzing();
  if (root && window.PBRooms) m.insertAdjacentHTML('afterbegin', window.PBRooms.wall(view, cards, today(), quiz || (view === 'review' && rv && rv.queue[rv.i] && cards.has(rv.queue[rv.i])), view === 'flags' && !quiz ? F.frames() : null));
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

const FLAG_LINE = {recall: 'Name yesterday\'s flag', late: 'Name your last flag', old: 'Name an older flag', new: 'Meet today\'s flag'};
function flagItem() {
  const f = F.status(); if (!f) return '';
  return `<button class="item" data-go="flags"><div class="t">${f.what === 'done' ? '✓ Flags done' : '⚑ ' + FLAG_LINE[f.what]}</div><div class="s">${f.what === 'done' ? f.count + ' of ' + f.total + ' countries. Next one tomorrow.' : f.what === 'new' ? 'One new country a day, under a minute' : 'Then today\'s new one unlocks'}</div></button>`;
}
function vToday(m) {
  const q = reviewQueue(); const dueN = [...cards.values()].filter(isDue).length;
  const j = journal.get(today()) || {};
  const journaled = !!(j.text || (j.answers && Object.values(j.answers).some(Boolean)));
  const drilled = [...stats.values()].some(s => s.day === today());
  const ideas = [...cards.values()].filter(c => c.deck === 'ideas' || c.deck === 'quotes');
  const sparkId = (() => { if (!ideas.length) return null; const n = [...today()].reduce((a, c) => a * 33 + c.charCodeAt(0) >>> 0, 5); return ideas.sort((a, b) => a.id < b.id ? -1 : 1)[n % ideas.length].id; })();
  const spark = sparkId && cards.get(sparkId);
  const old = [...journal.entries()].filter(([d, x]) => d <= addDays(today(), -7) && (x.text || x.answers));
  const memory = old.length ? old[Math.floor((Date.now() / 864e5) % old.length)] : null;
  m.innerHTML = `
  <p class="muted small" style="margin:0">${esc(longDate(today()))}</p>
  <h1>Your pocket book</h1>
  <div class="stats" style="margin-top:12px">
    <div class="stat"><b>${q.length}</b><span>to review</span></div>
    <div class="stat"><b>${cards.size}</b><span>cards</span></div>
    <div class="stat"><b>${streak()}</b><span>day streak</span></div>
  </div>
  <h2>Today's reps</h2>
  <div class="list">
    ${flagItem()}
    <button class="item" data-go="review"><div class="t">${q.length ? '↻ Review ' + q.length + ' card' + (q.length === 1 ? '' : 's') : '✓ Reviews done'}</div><div class="s">${q.length ? 'Try to recall before you flip. ' + (dueN ? dueN + ' due, ' : '') + 'about ' + Math.max(1, Math.round(q.length * 0.3)) + ' min' : 'Come back tomorrow, or add new cards'}</div></button>
    <button class="item" data-go="gym"><div class="t">${drilled ? '✓ ' : '✦ '}One memory drill</div><div class="s">${drilled ? 'Done today. Another one never hurts.' : 'Two minutes in the Gym: free recall, word chain, Mozzie mode…'}</div></button>
    <button class="item" data-go="journal"><div class="t">${journaled ? '✓ ' : '✎ '}Write today down</div><div class="s">${journaled ? 'Saved. Future you says thanks.' : esc(promptsFor(today())[0])}</div></button>
  </div>
  ${spark ? `<h2>Spark for today</h2>
  <div class="box hl ${spark.deck === 'quotes' ? 'quote' : ''}">
    <p class="small muted" style="margin-bottom:4px">Before you tap, try to say what you know about it.</p>
    <div class="front">${esc(spark.deck === 'quotes' ? spark.front : shortTitle(spark))}</div>
    <div id="sparkBack" hidden><hr style="border:0;border-top:1px solid var(--line);margin:12px 0"><div class="back">${esc(spark.deck === 'quotes' ? spark.back : spark.back)}</div>${spark.where ? `<div class="where">${esc(spark.where)}</div>` : ''}</div>
    <div class="row" style="margin-top:12px"><button class="btn sm ghost" data-act="spark-show">Show</button><span class="muted small">Then try to bring it up in a conversation today.</span></div>
  </div>` : ''}
  ${memory ? `<h2>Remember this?</h2><div class="box"><p class="small muted">${esc(shortDate(memory[0]))}</p><p style="white-space:pre-wrap">${esc(snippet(memory[1]))}</p><button class="link" data-act="open-day" data-day="${memory[0]}">Open that day</button></div>` : ''}
  `;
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
function homeFlag() { // filled in place, so progress arriving late never restarts the welcome
  const el = $('homeFlag'); if (!el) return;
  const f = F.status(); el.hidden = !f || f.what === 'done'; if (!el.hidden) el.textContent = '⚑ ' + FLAG_LINE[f.what];
}
function vHome(m) {
  const c = dailyPick();
  const cur = m.querySelector('.home');
  if (cur && cur.dataset.card === (c ? c.id : '')) { homeFlag(); return; } // sync updates shouldn't restart the welcome
  const play = !homePlayed && !!c && !calm(); if (c) homePlayed = true;
  const late = !!document.getElementById('intro');
  const q = c && c.deck === 'quotes';
  m.innerHTML = `<section class="home ${play ? 'play' : 'still'} ${late ? 'late' : ''}" data-card="${c ? c.id : ''}">
    <img class="bg" src="home.jpg" alt="">
    <div class="twinkle" aria-hidden="true"></div>
    <h1 class="welcome" aria-label="Welcome, learner"><span>WELCOME</span><span>LEARNER</span></h1>
    ${c ? `<button class="daily ${q ? 'is-quote' : ''}" data-act="view" data-id="${c.id}">
      ${q ? `<span class="d-body">${esc(c.front)}</span><span class="d-who">${esc(c.back.split('\n')[0])}</span>`
          : `<span class="d-title">${esc(shortTitle(c))}</span><span class="d-body">${esc(firstSentence(c.back))}</span>`}
    </button>` : ''}
    <button class="home-flag" id="homeFlag" data-go="flags" hidden></button>
  </section>`;
  homeFlag();
}
function snippet(j) { const parts = []; if (j.answers) Object.entries(j.answers).forEach(([q, a]) => { if (a) parts.push(a); }); if (j.text) parts.push(j.text); const s = parts.join(' · '); return s.length > 280 ? s.slice(0, 280) + '…' : s; }

/* =========================== REVIEW =========================== */
let rv = null; // {queue, i, shown, attempt, done, deck}
function startReview(deck) { const qq = reviewQueue(deck); rv = {queue: qq.map(c => c.id), i: 0, shown: false, attempt: '', done: 0, total: qq.length, deck}; }
function vReview(m) {
  if (!rv) startReview(null);
  const id = rv.queue[rv.i]; const c = id && cards.get(id);
  if (!c) {
    m.innerHTML = `<h1>Review</h1>
    <div class="box empty"><div class="big">✓</div><p style="margin-top:10px">${rv.done ? `Nice. You reviewed ${rv.done} card${rv.done === 1 ? '' : 's'}.` : 'Nothing due right now.'}</p>
    <p class="small">Cards come back right before you'd forget them. That spacing is what makes them stick.</p></div>
    <h2>Extra practice</h2><p class="muted small">Pull cards early from one deck (doesn't change the schedule much, good for warmups).</p>
    <div class="row">${DECKS.map(d => `<button class="btn sm plain" data-act="cram" data-deck="${d.id}">${d.name}</button>`).join('')}</div>`;
    return;
  }
  const left = rv.queue.length - rv.i;
  const q = c.deck === 'quotes';
  const prompt = q ? 'Who said it? Where is it from?' : c.deck === 'music' ? 'How does it go? First line, hook, beat…' : c.deck === 'me' ? 'Picture it. What comes back?' : 'Explain it like you would in a conversation.';
  const preview = [1, 2, 3, 4].map(r => ivlLabel(schedule(c, r).ivl));
  m.innerHTML = `
  <div class="row"><h1 class="grow" style="margin:0">Review</h1><span class="muted small">${left} left</span></div>
  <div class="progress"><i style="width:${rv.total ? Math.round(100 * rv.done / Math.max(rv.total, rv.done + left)) : 0}%"></i></div>
  <div class="box ${q ? 'quote' : ''}">
    <span class="chip deck-${c.deck}">${esc(deckName(c.deck))}</span>${(c.tags || []).map(t => `<span class="chip">${esc(t)}</span>`).join('')}${isNew(c) ? '<span class="chip" style="background:var(--hi);color:#5b4a00">new</span>' : ''}
    <div class="front" style="margin-top:6px">${esc(c.front)}</div>
    ${!rv.shown ? `
      <label class="f" for="attempt">${prompt}</label>
      <textarea id="attempt" placeholder="Type what you remember, or just say it out loud. Guessing counts.">${esc(rv.attempt)}</textarea>
      <button class="btn wide" style="margin-top:10px" data-act="reveal">Show answer <kbd>space</kbd></button>
      <p class="small muted" style="margin-top:8px">The struggle to remember is the workout. Give it a real try first, even 10 seconds.</p>`
    : `
      ${rv.attempt.trim() ? `<div class="attempt"><b class="small">You said:</b>\n${esc(rv.attempt)}</div>` : ''}
      <hr style="border:0;border-top:1px solid var(--line);margin:12px 0">
      <div class="back">${esc(c.back)}</div>
      ${c.where ? `<div class="where"><b class="small">Where it comes up:</b> ${esc(c.where)}</div>` : ''}
      ${linksHtml(c, true)}
      <div class="rate">
        <button class="r1" data-rate="1">Forgot<small>${preview[0]}</small></button>
        <button class="r2" data-rate="2">Hard<small>${preview[1]}</small></button>
        <button class="r3" data-rate="3">Got it<small>${preview[2]}</small></button>
        <button class="r4" data-rate="4">Easy<small>${preview[3]}</small></button>
      </div>
      <p class="small muted" style="margin-top:8px">Keys <kbd>1</kbd>–<kbd>4</kbd>. <button class="link" data-act="edit" data-id="${c.id}">Edit card</button> · <button class="link" data-act="add-where" data-id="${c.id}">Add "where it comes up"</button></p>`}
  </div>`;
  const ta = $('attempt'); if (ta) { ta.addEventListener('input', () => { rv.attempt = ta.value; }); }
}
function linksHtml(c, compact) {
  const ls = (c.links || []).map(l => ({...l, c: cards.get(l.id)})).filter(l => l.c);
  if (!ls.length) return compact ? '' : '<p class="muted small">No links yet. Linking ideas is what makes them pop up mid-conversation.</p>';
  return `<div class="links" style="margin-top:10px"><b class="small muted">Connected to</b><div class="list" style="margin-top:4px">${ls.map(l => `<button class="item" data-act="view" data-id="${l.id}"><div class="t">${esc(shortTitle(l.c))}</div>${l.note ? `<div class="s">${esc(l.note)}</div>` : ''}</button>`).join('')}</div></div>`;
}
function rate(r) {
  const id = rv.queue[rv.i]; const c = cards.get(id); if (!c) return;
  patchCard(id, schedule(c, r));
  rv.done++; rv.i++; rv.shown = false; rv.attempt = '';
  if (r === 1) rv.queue.push(id); // see it again this session
  render();
}

/* =========================== GYM =========================== */
const WORDS = 'anchor apple arrow balloon banana barrel basket beach bell bicycle blanket bottle bridge broom bucket butterfly cactus camera candle castle cat chain chair cheese chimney clock cloud coin comb crown cup curtain desk diamond dolphin door dragon drum eagle egg elephant envelope feather fence flag flute fork fountain frog garden ghost giraffe glove guitar hammer harp hat helmet honey horse igloo island jacket jar kettle key kite ladder lamp lemon lighthouse lion lock magnet map mask mirror monkey moon mountain mushroom needle nest notebook ocean octopus orange owl paint pancake parrot peach pencil piano pillow pineapple pirate pizza planet pumpkin puzzle queen rabbit radio rainbow ring robot rocket rope saddle sandwich scarf scissors shark shell ship shoe skateboard snake snowman sock spider spoon stamp star statue sun sword table taco teapot tent tiger tooth torch tower tractor train treasure trumpet tunnel umbrella vase violin volcano wagon wallet whale whistle window wizard wolf zebra'.split(' ');
const TOPICS = ['money', 'relationships', 'school', 'social media', 'music', 'work', 'sports', 'food', 'politics', 'family', 'technology', 'religion', 'friendship', 'the news', 'video games', 'movies', 'travel', 'getting older', 'fame', 'making art', 'decisions', 'arguments', 'luck', 'habits', 'the future'];
let gym = null;
const DRILLS = [
  {id:'free', em:'🧠', name:'Free recall', sub:'Name as many Pocket Book ideas as you can, no cues. 90 sec.'},
  {id:'topic', em:'💬', name:'Conversation hooks', sub:'Get a random topic. What from your book fits it?'},
  {id:'monty', em:'🎩', name:'Mozzie mode', sub:'Quote ↔ who said it, Mozzie style.'},
  {id:'chain', em:'🔗', name:'Word chain', sub:'Memorize 10 words with a story. Builds encoding skill.'},
  {id:'yesterday', em:'🕰', name:'Yesterday replay', sub:'Rebuild yesterday from memory, then check your journal.'},
  {id:'bridge', em:'🌉', name:'Bridge two ideas', sub:'Connect two random cards. Links = more ways back in.'},
  {id:'song', em:'🎵', name:'Song recall', sub:'Hum the hook before you hit play.'},
];
function scoresFor(id) { return [...stats.values()].filter(s => s.drill === id).sort((a, b) => a.at - b.at); }
function bars(id) { const s = scoresFor(id).slice(-20); if (!s.length) return ''; const mx = Math.max(...s.map(x => x.max ? x.score / x.max : x.score), 1); return `<div class="bars" title="Your last ${s.length} scores">${s.map(x => `<i style="height:${Math.max(5, Math.round(100 * (x.max ? x.score / x.max : x.score) / mx))}%"></i>`).join('')}</div>`; }
function vGym(m) {
  if (!gym) {
    m.innerHTML = `<h1>Memory gym</h1>
    <p class="muted">Short drills that train pulling things up <i>without</i> a cue, which is the exact thing that's hard for you. One a day is plenty.</p>
    <div class="drills">${DRILLS.map(d => { const s = scoresFor(d.id); const last = s[s.length - 1]; return `<button class="drill" data-drill="${d.id}"><em>${d.em}</em><b>${d.name}</b><span>${d.sub}</span>${last ? `<span class="small" style="color:var(--acc)">Last: ${last.max ? last.score + '/' + last.max : last.score} · ${s.length}×</span>` : ''}</button>`; }).join('')}</div>
    <h2>Why these work</h2>
    <div class="box small">
    <p><b>Retrieval practice:</b> trying to recall (even failing) strengthens the path back to a memory far more than re-reading.</p>
    <p><b>Elaboration and links:</b> every connection you make is another cue that can trigger the idea in a conversation.</p>
    <p style="margin:0"><b>Encoding strategies:</b> stories and images (the word chain) make new things stick, and the skill carries over.</p></div>`;
    return;
  }
  ({free: gFree, topic: gTopic, monty: gMonty, chain: gChain, yesterday: gYesterday, bridge: gBridge, song: gSong}[gym.id])(m);
}
const backBtn = '<button class="link" data-act="gym-home">← Gym</button>';
function countdown(sec, el, done) { if (!gym.end) gym.end = Date.now() + sec * 1000; let t; const tick = () => { t = Math.max(0, Math.round((gym.end - Date.now()) / 1000)); if (el) el.textContent = Math.floor(t / 60) + ':' + pad(t % 60); if (t <= 0) { stopTimers(); gym.end = 0; done(); } }; tick(); timers.push(setInterval(tick, 1000)); }

// --- free recall
function gFree(m) {
  const pool = [...cards.values()].filter(c => c.deck === 'ideas');
  if (gym.step === 0) {
    m.innerHTML = `${backBtn}<h1>Free recall</h1><p>You'll get 90 seconds. Type every idea from your Pocket Book you can think of, one per line. Concepts, events, words, anything. Don't worry about spelling.</p>
    <p class="muted small">Tip: walk through categories in your head (philosophy, psychology, history, words, places).</p>
    <button class="btn wide" data-act="free-start">Start</button>${bars('free')}`;
  } else if (gym.step === 1) {
    m.innerHTML = `${backBtn}<div class="timer" id="clock"></div><textarea id="freeTa" style="min-height:240px" placeholder="Occam's razor\nTulip mania\n…">${esc(gym.text || '')}</textarea><button class="btn wide" style="margin-top:10px" data-act="free-done">I'm done</button>`;
    const ta = $('freeTa'); ta.focus(); ta.addEventListener('input', () => gym.text = ta.value);
    countdown(90, $('clock'), () => { gym.step = 2; render(); });
  } else {
    const lines = (gym.text || '').split('\n').map(s => s.trim()).filter(Boolean);
    const hits = new Set(); const unmatched = [];
    lines.forEach(l => { const c = bestMatch(l, pool, hits); if (c) hits.add(c.id); else unmatched.push(l); });
    if (!gym.logged) { gym.logged = 1; logStat('free', hits.size, pool.length); }
    const missed = shuffle(pool.filter(c => !hits.has(c.id))).slice(0, 6);
    m.innerHTML = `${backBtn}<h1>${hits.size} idea${hits.size === 1 ? '' : 's'} recalled</h1><p class="muted">out of ${pool.length} in your book, with zero cues. That's the number to grow.</p>${bars('free')}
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
    m.innerHTML = `${backBtn}<h1>Conversation hooks</h1><p>Someone brings up:</p><div class="box hl"><div class="front" style="text-align:center">${esc(gym.topic)}</div></div>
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
    m.innerHTML = `${backBtn}<h1>${lines.length} hook${lines.length === 1 ? '' : 's'} for "${esc(gym.topic)}"</h1>
    ${found.length ? `<p>Save these so the card remembers where it fits. Next time "${esc(gym.topic)}" comes up, it's one more cue.</p><div class="list">${found.map((f, i) => `<div class="box" style="margin:0"><b>${esc(shortTitle(f.c))}</b><p class="small muted" style="margin:4px 0 8px">${esc(f.l)}</p><button class="btn sm ghost" data-act="save-hook" data-id="${f.c.id}" data-i="${i}">Add to "where it comes up"</button></div>`).join('')}</div>` : '<p class="muted">None matched a card exactly, but the thinking still counts.</p>'}
    ${tagged.length ? `<h2>Cards you've tied to this before</h2><div>${tagged.map(c => `<span class="chip">${esc(shortTitle(c))}</span>`).join('')}</div>` : ''}
    <div class="row" style="margin-top:14px"><button class="btn grow" data-act="topic-new">Another topic</button><button class="btn plain" data-act="gym-home">Done</button></div>`;
    gym.found = found;
  }
}
// --- monty mode
function gMonty(m) {
  const qs = [...cards.values()].filter(c => c.deck === 'quotes');
  if (!qs.length) { m.innerHTML = `${backBtn}<h1>Mozzie mode</h1><p class="empty">Add some quotes to the Quotes deck first.</p>`; return; }
  if (!gym.round) { gym.round = shuffle(qs).slice(0, Math.min(8, qs.length)).map(c => ({id: c.id, dir: Math.random() < .5 ? 'who' : 'what'})); gym.i = 0; gym.score = 0; gym.shown = false; }
  const r = gym.round[gym.i];
  if (!r) {
    if (!gym.logged) { gym.logged = 1; logStat('monty', gym.score, gym.round.length); }
    m.innerHTML = `${backBtn}<h1>${gym.score} / ${gym.round.length}</h1><p class="muted">Mozzie would be proud. Or at least suspicious.</p>${bars('monty')}<div class="row" style="margin-top:12px"><button class="btn grow" data-act="monty-again">Again</button><button class="btn plain" data-act="gym-home">Done</button></div>`; return;
  }
  const c = cards.get(r.id); const who = c.back.split('\n')[0];
  m.innerHTML = `${backBtn}<div class="row"><h1 class="grow">Mozzie mode</h1><span class="muted small">${gym.i + 1}/${gym.round.length}</span></div>
  <div class="box quote">${r.dir === 'who' ? `<p class="small muted">Who said it?</p><div class="front">${esc(c.front)}</div>` : `<p class="small muted">Give a quote from…</p><div class="front" style="font-style:normal">${esc(who)}</div>`}
  ${gym.shown ? `<hr style="border:0;border-top:1px solid var(--line);margin:12px 0"><div class="back">${r.dir === 'who' ? '— ' + esc(c.back) : esc(c.front)}</div>
    <div class="row" style="margin-top:12px"><button class="btn grow" style="background:var(--good)" data-act="monty-mark" data-ok="1">Nailed it</button><button class="btn grow" style="background:var(--bad)" data-act="monty-mark" data-ok="0">Missed</button></div>`
  : `<p class="small muted" style="margin-top:10px">Say it out loud, like you're dropping it in conversation.</p><button class="btn wide" data-act="monty-show">Reveal</button>`}</div>`;
}
// --- word chain
function gChain(m) {
  if (gym.step === 0) {
    m.innerHTML = `${backBtn}<h1>Word chain</h1><p>You'll see 10 words for 60 seconds. Link them into one weird, vivid story in order (the <i>anchor</i> sinks onto a <i>piano</i> that a <i>giraffe</i> is playing…). Strange and visual beats logical.</p><p>Then a 20 second distraction, then you write down as many as you can.</p><button class="btn wide" data-act="chain-start">Start</button>${bars('chain')}`;
  } else if (gym.step === 1) {
    m.innerHTML = `${backBtn}<div class="timer" id="clock"></div><div class="words">${gym.words.map((x, i) => `<div>${i + 1}. ${esc(x)}</div>`).join('')}</div><button class="btn wide plain" data-act="chain-skip">I've got my story</button>`;
    countdown(60, $('clock'), () => { gym.step = 2; render(); });
  } else if (gym.step === 2) {
    const n = 100 + Math.floor(Math.random() * 300);
    m.innerHTML = `${backBtn}<h1>Distraction</h1><p>Count backwards by 7 from <b>${n}</b>, out loud or in your head.</p><div class="timer" id="clock"></div>`;
    countdown(20, $('clock'), () => { gym.step = 3; render(); });
  } else if (gym.step === 3) {
    m.innerHTML = `${backBtn}<h1>Write them down</h1><p class="muted">Replay your story. Any order is fine.</p><textarea id="chainTa" style="min-height:200px">${esc(gym.text || '')}</textarea><button class="btn wide" style="margin-top:10px" data-act="chain-check">Check</button>`;
    const ta = $('chainTa'); ta.focus(); ta.addEventListener('input', () => gym.text = ta.value);
  } else {
    const got = new Set(tokens(gym.text || '').map(t => t.replace(/s$/, '')));
    const res = gym.words.map(x => ({x, ok: got.has(x.replace(/s$/, ''))}));
    const score = res.filter(r => r.ok).length;
    if (!gym.logged) { gym.logged = 1; logStat('chain', score, 10); }
    m.innerHTML = `${backBtn}<h1>${score} / 10</h1><p class="muted">${score >= 9 ? 'That story did its job.' : score >= 6 ? 'Solid. Make the images weirder and bigger next time.' : 'Keep at it. The story method takes a few rounds to click.'}</p><div class="words">${res.map(r => `<div class="${r.ok ? 'hit' : 'miss'}">${esc(r.x)}</div>`).join('')}</div>${bars('chain')}<div class="row" style="margin-top:12px"><button class="btn grow" data-act="chain-again">Again</button><button class="btn plain" data-act="gym-home">Done</button></div>`;
  }
}
// --- yesterday replay
function gYesterday(m) {
  const y = addDays(today(), -1); const yj = journal.get(y);
  if (gym.step === 0) {
    m.innerHTML = `${backBtn}<h1>Yesterday replay</h1><p class="muted">${esc(longDate(y))}</p>
    <p>Walk through yesterday from waking up to going to sleep. Write anything that comes back, one thing per line:</p>
    <ul class="small muted" style="margin-top:0"><li>What you ate, and where</li><li>Who you talked to, and one thing they said</li><li>What you listened to or watched</li><li>One moment you could picture: where were you, what did it look like?</li></ul>
    <textarea id="yTa" style="min-height:220px">${esc(gym.text || '')}</textarea><button class="btn wide" style="margin-top:10px" data-act="y-done">Done, show me my journal</button>`;
    const ta = $('yTa'); ta.addEventListener('input', () => gym.text = ta.value);
  } else {
    const lines = (gym.text || '').split('\n').filter(s => s.trim()).length;
    if (!gym.logged) { gym.logged = 1; logStat('yesterday', lines, 0); saveJournal(today(), {recall: gym.text || ''}); }
    m.innerHTML = `${backBtn}<h1>${lines} thing${lines === 1 ? '' : 's'} recalled</h1>${bars('yesterday')}
    <h2>What you wrote yesterday</h2>${yj ? `<div class="box" style="white-space:pre-wrap">${esc(fullEntry(yj))}</div><p class="small muted">Anything you'd forgotten? Seeing it again now (after trying) is what makes it stick.</p>` : `<div class="box muted">No journal entry for yesterday. Write in the Journal tonight, and this drill gets a lot better tomorrow.</div>`}
    <button class="btn wide" data-act="gym-home">Done</button>`;
  }
}
function fullEntry(j) { const p = []; if (j.answers) Object.entries(j.answers).forEach(([q, a]) => { if (a) p.push(q + '\n' + a); }); if (j.text) p.push(j.text); return p.join('\n\n'); }
// --- bridge
function gBridge(m) {
  const pool = [...cards.values()].filter(c => c.deck === 'ideas' || c.deck === 'quotes');
  if (pool.length < 2) { m.innerHTML = `${backBtn}<p class="empty">Add a couple more cards first.</p>`; return; }
  if (!gym.pair) gym.pair = shuffle(pool).slice(0, 2).map(c => c.id);
  const [a, b] = gym.pair.map(id => cards.get(id));
  m.innerHTML = `${backBtn}<h1>Bridge two ideas</h1><p class="muted">How are these connected? Or when could both come up in the same conversation? Any link counts, even a silly one.</p>
  ${[a, b].map(c => `<div class="box ${c.deck === 'quotes' ? 'quote' : ''}"><div class="front" style="font-size:19px">${esc(c.deck === 'quotes' ? c.front : shortTitle(c))}</div><details class="small" style="margin-top:6px"><summary class="muted">peek</summary><div class="back">${esc(c.back)}</div></details></div>`).join('<div style="text-align:center;font-size:22px">⇅</div>')}
  <textarea id="brTa" placeholder="Both are about…">${esc(gym.text || '')}</textarea>
  <div class="row" style="margin-top:10px"><button class="btn grow" data-act="bridge-save">Save link</button><button class="btn plain" data-act="bridge-skip">New pair</button></div>${bars('bridge')}`;
  const ta = $('brTa'); ta.addEventListener('input', () => gym.text = ta.value);
}
// --- songs
function gSong(m) {
  const songs = [...cards.values()].filter(c => c.deck === 'music');
  if (!songs.length) {
    m.innerHTML = `${backBtn}<h1>Song recall</h1><p>Add songs you love to the Music deck: <b>song – artist</b> on the front, the <b>first line or hook</b> on the back.</p><p class="muted small">Then before you play a song, come here (or just do it in your head): try to hum the opening or say the first line. Even missing helps, because the attempt builds the path.</p><button class="btn wide" data-act="new-card" data-deck="music">Add a song</button>`; return;
  }
  if (!gym.song) { gym.song = pick(songs).id; gym.shown = false; }
  const c = cards.get(gym.song);
  m.innerHTML = `${backBtn}<h1>Song recall</h1><div class="box"><div class="front">${esc(c.front)}</div>
  ${gym.shown ? `<hr style="border:0;border-top:1px solid var(--line);margin:12px 0"><div class="back">${esc(c.back)}</div><div class="row" style="margin-top:12px"><button class="btn grow" style="background:var(--good)" data-act="song-mark" data-ok="1">Got it</button><button class="btn grow" style="background:var(--warn)" data-act="song-mark" data-ok="0.5">Partly</button><button class="btn grow" style="background:var(--bad)" data-act="song-mark" data-ok="0">Blank</button></div>`
  : `<p class="muted small" style="margin-top:8px">Hum the intro. Say the first line. What's the beat like? What's the hook? Give it 20 seconds before you look.</p><button class="btn wide" data-act="song-show">Check</button>`}</div>
  <p class="small muted">Best version: do this right before you press play on the real song.</p>`;
}

/* =========================== BOOK (library) =========================== */
let bk = {deck: 'all', q: '', tag: ''};
function vBook(m) {
  const q = bk.q.trim().toLowerCase();
  let list = [...cards.values()].filter(c => (bk.deck === 'all' || c.deck === bk.deck) && (!bk.tag || (c.tags || []).includes(bk.tag)) && (!q || (c.front + ' ' + c.back + ' ' + (c.where || '') + ' ' + (c.tags || []).join(' ')).toLowerCase().includes(q)));
  list.sort((a, b) => (a.deck > b.deck ? 1 : a.deck < b.deck ? -1 : (a.order ?? a.created ?? 0) - (b.order ?? b.created ?? 0)));
  const tags = [...new Set([...cards.values()].filter(c => bk.deck === 'all' || c.deck === bk.deck).flatMap(c => c.tags || []))].sort();
  const counts = {}; cards.forEach(c => counts[c.deck] = (counts[c.deck] || 0) + 1);
  const hadFocus = document.activeElement && document.activeElement.id === 'bkq';
  m.innerHTML = `<div class="row"><h1 class="grow" style="margin:0">The book</h1><button class="btn sm" data-act="new-card" data-deck="${bk.deck === 'all' ? 'ideas' : bk.deck}">+ Card</button></div>
  <input type="search" id="bkq" placeholder="Search ${cards.size} cards" value="${esc(bk.q)}" style="margin:12px 0 8px">
  <div><button class="chip ${bk.deck === 'all' ? 'on' : ''}" data-deck-f="all">All ${cards.size}</button>${DECKS.map(d => `<button class="chip ${bk.deck === d.id ? 'on' : ''}" data-deck-f="${d.id}">${d.name} ${counts[d.id] || 0}</button>`).join('')}</div>
  ${tags.length ? `<div style="margin-top:2px">${tags.map(t => `<button class="chip ${bk.tag === t ? 'on' : ''}" data-tag-f="${esc(t)}" style="font-weight:600">#${esc(t)}</button>`).join('')}</div>` : ''}
  <div class="list" style="margin-top:10px">${list.length ? list.map(c => `<button class="item" data-act="view" data-id="${c.id}"><div class="t">${esc(c.deck === 'quotes' ? c.front : shortTitle(c))}</div><div class="s">${esc(c.deck === 'quotes' ? '— ' + c.back.split('\n')[0] : c.back.replace(/\n/g, ' '))}</div></button>`).join('') : `<p class="empty">${cards.size ? 'Nothing matches.' : 'No cards yet.'}</p>`}</div>`;
  const inp = $('bkq'); inp.addEventListener('input', () => { bk.q = inp.value; const pos = inp.selectionStart; render(); const n = $('bkq'); n.focus(); n.setSelectionRange(pos, pos); });
  if (hadFocus) inp.focus();
}
function viewCard(id) {
  const c = cards.get(id); if (!c) return;
  const sched = c.due ? `Next review ${c.due <= today() ? 'today' : shortDate(c.due)} · seen ${c.reps || 0}× in a row` : 'New, not reviewed yet';
  openSheet(`<div class="row"><span class="chip deck-${c.deck}">${esc(deckName(c.deck))}</span>${(c.tags || []).map(t => `<span class="chip">#${esc(t)}</span>`).join('')}<span class="grow"></span><button class="icon" data-act="close">✕</button></div>
  <div class="${c.deck === 'quotes' ? 'quote' : ''}"><div class="front" style="margin:8px 0 10px">${esc(c.front)}</div><div class="back">${esc(c.back)}</div></div>
  ${c.where ? `<div class="where"><b class="small">Where it comes up:</b> ${esc(c.where)}</div>` : ''}
  ${linksHtml(c, false)}
  <p class="small muted" style="margin-top:12px">${esc(sched)}</p>
  <div class="row" style="margin-top:8px"><button class="btn sm" data-act="edit" data-id="${c.id}">Edit</button><button class="btn sm ghost" data-act="link-pick" data-id="${c.id}">+ Link</button><button class="btn sm plain" data-act="del" data-id="${c.id}" style="margin-left:auto">Delete</button></div>`);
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
      else { const n = saveCard({id: uid(), ...data, links: [], created: Date.now(), order: Date.now()}); closeSheet(); flash('Added. It will show up in Review.'); if (view === 'book') viewCard(n.id); }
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
let jDay = null;
function vJournal(m) {
  const day = jDay || today(); const j = journal.get(day) || {}; const ps = (j.answers && Object.keys(j.answers).length) ? Object.keys(j.answers) : promptsFor(day);
  const days = [...journal.keys()].sort().reverse().filter(d => d !== day).slice(0, 30);
  m.innerHTML = `<div class="row"><h1 class="grow" style="margin:0">${day === today() ? 'Today' : esc(shortDate(day))}</h1>${day !== today() ? '<button class="btn sm plain" data-act="j-today">Back to today</button>' : ''}</div>
  <p class="muted small">${esc(longDate(day))}. Short is fine. You're leaving cues for future you.</p>
  <form id="jForm">${ps.map((p, i) => `<label class="f">${esc(p)}</label><textarea name="a${i}" style="min-height:60px">${esc((j.answers || {})[p] || '')}</textarea>${(j.answers || {})[p] ? `<button type="button" class="link small" data-act="j-card" data-q="${esc(p)}">Make this a Me card</button>` : ''}`).join('')}
  <label class="f">Anything else</label><textarea name="text" style="min-height:120px">${esc(j.text || '')}</textarea>
  ${j.recall ? `<label class="f">Your yesterday replay</label><div class="box small" style="white-space:pre-wrap;margin-top:0">${esc(j.recall)}</div>` : ''}
  <button class="btn wide" style="margin-top:12px">Save</button></form>
  ${days.length ? `<h2>Past days</h2><div class="list">${days.map(d => `<button class="item" data-act="open-day" data-day="${d}"><div class="t">${esc(shortDate(d))}</div><div class="s">${esc(snippet(journal.get(d)))}</div></button>`).join('')}</div>` : ''}`;
  const f = $('jForm');
  const collect = () => { const answers = {}; ps.forEach((p, i) => answers[p] = f['a' + i].value.trim()); return {answers, text: f.text.value.trim()}; };
  let t; f.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { saveJournal(day, collect()); $('sync').textContent = 'Saved'; }, 800); });
  f.addEventListener('submit', e => { e.preventDefault(); clearTimeout(t); saveJournal(day, collect()); flash('Saved'); render(); });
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
  <h2>Import from Quizlet</h2>
  <p class="small muted">In Quizlet open the set, ⋯ → Export. Set "Between term and definition" to <b>Custom: ||</b> and "Between rows" to <b>Custom: ##</b> (so multi-line answers survive), copy, and paste here.</p>
  <select id="impDeck">${DECKS.map(d => `<option value="${d.id}">Into ${d.name}</option>`).join('')}</select>
  <textarea id="impText" style="margin-top:8px" placeholder="term||definition##term||definition"></textarea>
  <div class="row" style="margin-top:6px"><input type="text" id="impSep" value="||" style="width:80px" aria-label="Between term and definition"><input type="text" id="impRow" value="##" style="width:80px" aria-label="Between rows"><input type="text" id="impTag" placeholder="Tag (optional)" class="grow" style="width:auto"></div>
  <button class="btn wide" style="margin-top:8px" data-act="import">Import</button>
  <h2>Backup</h2><button class="btn sm plain" data-act="export">Download everything (JSON)</button>
  ${window.PB_RULES_BLOCKED ? rulesHelp() : ''}
  <p class="small muted" style="margin-top:20px">Pocket Book · data lives in your Firebase under users/&lt;you&gt;/pb_*</p>`, el => {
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
  const data = {exported: new Date().toISOString(), cards: [...cards.values()], journal: Object.fromEntries(journal), stats: [...stats.values()], flags: Object.fromEntries([...meta].filter(([k]) => k.startsWith('flag-')).map(([k, v]) => [k.slice(5), v]))};
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], {type: 'application/json'})); a.download = 'pocket-book-' + today() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$('menuBtn').addEventListener('click', openMenu);

/* =========================== events =========================== */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act],[data-go],[data-rate],[data-drill],[data-deck-f],[data-tag-f]'); if (!t) return;
  if (t.dataset.go) { if (t.dataset.go === 'review') rv = null; if (t.dataset.go === 'gym') gym = null; if (t.dataset.go === 'flags') F.enter(); go(t.dataset.go); return; }
  if (t.dataset.rate) { rate(+t.dataset.rate); return; }
  if (t.dataset.drill) { gym = {id: t.dataset.drill, step: 0}; if (t.dataset.drill === 'chain') gym.words = shuffle(WORDS).slice(0, 10); render(); window.scrollTo(0, 0); return; }
  if (t.dataset.deckF) { bk.deck = t.dataset.deckF; bk.tag = ''; render(); return; }
  if (t.dataset.tagF) { bk.tag = bk.tag === t.dataset.tagF ? '' : t.dataset.tagF; render(); return; }
  const a = t.dataset.act, id = t.dataset.id;
  switch (a) {
    case 'close': closeSheet(); break;
    case 'spark-show': $('sparkBack').hidden = false; t.remove(); break;
    case 'open-day': jDay = t.dataset.day; go('journal'); break;
    case 'j-today': jDay = null; render(); break;
    case 'j-card': { const day = jDay || today(); const ans = ((journal.get(day) || {}).answers || {})[t.dataset.q]; editCard(null, 'me', t.dataset.q.replace(/today/i, 'on ' + shortDate(day))); setTimeout(() => { const f = $('cardForm'); if (f) f.back.value = ans || ''; }, 60); break; }
    case 'reveal': revealCard(); break;
    case 'cram': { const ids = shuffle([...cards.values()].filter(c => c.deck === t.dataset.deck)).slice(0, 15).map(c => c.id); rv = {queue: ids, i: 0, shown: false, attempt: '', done: 0, total: ids.length}; render(); break; }
    case 'edit': closeSheet(); editCard(id); break;
    case 'add-where': closeSheet(); editCard(id); setTimeout(() => { const f = $('cardForm'); if (f) f.where.focus(); }, 80); break;
    case 'view': viewCard(id); break;
    case 'new-card': editCard(null, t.dataset.deck); break;
    case 'new-from': editCard(null, 'ideas', t.dataset.text); break;
    case 'del': closeSheet(); deleteCard(id); break;
    case 'link-pick': linkPicker(id); break;
    case 'link-do': { const note = ($('lnote') || {}).value || ''; linkCards(t.dataset.a, t.dataset.b, note.trim()); closeSheet(); viewCard(t.dataset.a); flash('Linked'); break; }
    case 'gym-home': gym = null; stopTimers(); render(); window.scrollTo(0, 0); break;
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
  }
});
function revealCard() { const ta = $('attempt'); if (ta) rv.attempt = ta.value; rv.shown = true; render(); }
document.addEventListener('keydown', e => {
  if (view !== 'review' || !rv || !$('sheet').hidden) return;
  const typing = /TEXTAREA|INPUT/.test((document.activeElement || {}).tagName);
  if (!rv.shown && ((e.key === ' ' && !typing) || (e.key === 'Enter' && (e.metaKey || e.ctrlKey)))) { e.preventDefault(); revealCard(); }
  else if (rv.shown && !typing && /^[1-4]$/.test(e.key)) rate(+e.key);
});

/* =========================== boot =========================== */
function loginScreen() {
  const m = $('main'); $('sync').textContent = '';
  $('tabs').hidden = true;
  m.innerHTML = `<div class="login"><h1>Pocket Book</h1><p class="muted">Your second brain, and a gym to train the first one. Sign in with the same account you use for MAP to sync between your phone and laptop.</p>
  <form id="lf"><input type="email" name="e" placeholder="Email" autocomplete="username" required style="margin-top:12px"><input type="password" name="p" placeholder="Password (6+ characters)" autocomplete="current-password" required minlength="6" style="margin-top:10px">
  <button class="btn wide" style="margin-top:12px">Sign in</button>
  <div class="row" style="margin-top:8px;justify-content:space-between"><button type="button" class="link" name="up">Create account</button><button type="button" class="link" name="fg">Forgot password?</button></div>
  <p class="err" id="lerr"></p></form>
  <p class="small muted" style="margin-top:24px">Or <button class="link" id="localBtn">use it on this device only</button> without an account.</p></div>`;
  const f = $('lf'), err = $('lerr');
  const msg = e => ({'auth/invalid-credential': 'Wrong email or password.', 'auth/email-already-in-use': 'That email already has an account. Sign in instead.', 'auth/weak-password': 'Use at least 6 characters.', 'auth/network-request-failed': 'You need internet to sign in the first time.', 'auth/too-many-requests': 'Too many tries. Wait a minute.'})[e.code] || 'Something went wrong: ' + (e.code || e.message);
  const run = fn => { err.textContent = ''; fn().catch(e => err.textContent = msg(e)); };
  f.addEventListener('submit', e => { e.preventDefault(); run(() => window.PBFB.signIn(f.e.value.trim(), f.p.value)); });
  f.up.addEventListener('click', () => { if (f.reportValidity()) run(() => window.PBFB.signUp(f.e.value.trim(), f.p.value)); });
  f.fg.addEventListener('click', () => { if (!f.e.value) { err.textContent = 'Type your email first.'; return; } run(() => window.PBFB.reset(f.e.value.trim()).then(() => { err.style.color = 'var(--good)'; err.textContent = 'Check your email for a reset link.'; })); });
  $('localBtn').addEventListener('click', () => { localStorage.setItem('pb-mode', 'local'); start(localStore()); });
}
function start(s) {
  store = s; $('tabs').hidden = false; go(view);
  $('sync').textContent = s.local ? 'On this device' : 'Syncing…';
  let seedChecked = false, metaLoaded = false, flagSig = null;
  const onErr = e => { console.error(e); if (e && e.code === 'permission-denied') { window.PB_RULES_BLOCKED = true; $('sync').textContent = 'Sync blocked'; flash('Sync is blocked by your Firebase rules. Open ⋯ for the fix.'); loaded.cards = loaded.meta = true; render(); } else $('sync').textContent = 'Offline'; };
  s.watch(COL.cards, snap => {
    cards.clear(); snap.docs.forEach(d => cards.set(d.id, {id: d.id, ...d.data()}));
    if (!snap.fromCache || snap.docs.length) loaded.cards = true;
    if (!snap.fromCache && !s.local) $('sync').textContent = 'Synced';
    if (loaded.cards && !seedChecked && metaLoaded) { seedChecked = true; maybeSeed(); }
    softRender();
  }, onErr);
  s.watch(COL.meta, snap => { meta.clear(); snap.docs.forEach(d => meta.set(d.id, d.data())); if (!snap.fromCache || snap.docs.length) metaLoaded = true; if (loaded.cards && !seedChecked && metaLoaded) { seedChecked = true; maybeSeed(); }
    const sig = JSON.stringify([...meta].filter(([k]) => k.startsWith('flag-')).sort()), first = metaLoaded && !loaded.meta; loaded.meta = metaLoaded;
    if (first || sig !== flagSig) { flagSig = sig; F.refresh(); if (['home', 'today', 'flags'].includes(view)) softRender(); }
  }, onErr);
  s.watch(COL.journal, snap => { journal.clear(); snap.docs.forEach(d => journal.set(d.id, d.data())); if (view === 'today') softRender(); }, () => {});
  s.watch(COL.stats, snap => { stats.clear(); snap.docs.forEach(d => stats.set(d.id, d.data())); }, () => {});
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

F.init({meta, ready: () => loaded.meta, render: () => { if (view === 'flags') render(); }, today, addDays, esc, shuffle, openSheet,
  save: (id, d) => { d = {...d, updated: Date.now()}; meta.set(id, d); w(store.set(COL.meta + '/' + id, d)); }});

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
