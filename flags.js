// Flags: one new country flag a day. You name yesterday's before the next one unlocks,
// and older ones come back at growing gaps. Progress is one small doc per flag: pb_meta/flag-<code>
//   {on: day learned, due: next day to ask, step: 0 = not named yet, then 1, 2, 3…, last: day last asked, old: day last asked as a throwback}
window.PBFlags = (() => {
  const LIST = (window.PB_FLAGS || []).map(([cc, name, cap, area, hook, also]) => ({cc, name, cap, area, hook, also: also || []}));
  const BY = new Map(LIST.map(f => [f.cc, f]));
  const AREAS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];
  const GAPS = [1, 4, 12, 35, 100, 200]; // days until the next ask, by step
  const TWINS = [['td', 'ro'], ['id', 'mc']]; // near-identical flags: naming the other one isn't a miss
  const twins = (a, b) => TWINS.some(t => t.includes(a) && t.includes(b));
  const $ = id => document.getElementById(id);

  let ctx = null; // {meta, ready, save, render, today, addDays, esc, shuffle, openSheet}
  let art = null, artState = ''; // '' | 'loading' | 'failed'
  let ui = null;   // the question on screen: {cc, kind, typed, hint, choices, note, phase: 'ask' | 'right' | 'shown', again}
  let drill = null; // extra practice: {queue, i, score}

  /* ---------- progress ---------- */
  const entry = cc => ctx.meta.get('flag-' + cc);
  const learned = () => LIST.filter(f => entry(f.cc));
  function save(cc, e) { ctx.save('flag-' + cc, e); }
  function plan() {
    const t = ctx.today(), have = learned().map(f => ({f, e: entry(f.cc)}));
    const due = have.filter(x => x.e.due <= t).sort((a, b) => a.e.due < b.e.due ? -1 : a.e.due > b.e.due ? 1 : 0);
    const cap = Math.min(4, 2 + Math.floor(have.length / 40));
    const oldDone = have.filter(x => x.e.old === t).length;
    const got = have.find(x => x.e.on >= t && !x.e.knew);
    return {
      first: due.filter(x => !x.e.step).map(x => x.f.cc),
      old: due.filter(x => x.e.step).slice(0, Math.max(0, cap - oldDone)).map(x => x.f.cc),
      todays: got && got.f, next: got ? null : LIST.find(f => !entry(f.cc)) || null, count: have.length,
    };
  }
  function record(cc, kind, ok) {
    const t = ctx.today(), e = entry(cc) || {on: t, step: 0};
    const step = ok ? Math.min((e.step || 0) + 1, GAPS.length - 1) : e.step ? Math.max(1, e.step - 1) : 0;
    save(cc, {...e, step, last: t, due: ctx.addDays(t, ok ? GAPS[step] : 1), ...(kind === 'old' ? {old: t} : {})});
  }
  // what the rest of the app shows: 'recall' (yesterday's flag) | 'late' (same, after days off) | 'old' | 'new' | 'done' | null while loading
  function status() {
    if (!ctx || !ctx.ready()) return null;
    const p = plan(); const late = p.first.length && entry(p.first[0]).on !== ctx.addDays(ctx.today(), -1);
    return {what: late ? 'late' : p.first.length ? 'recall' : p.old.length ? 'old' : p.next ? 'new' : 'done', count: p.count, total: LIST.length};
  }
  // the drawing to tease on Home: the flag you're about to name (a new one stays a surprise)
  const peek = () => { if (!art || !ctx.ready()) return ''; const p = plan(), cc = p.first[0] || p.old[0]; return cc ? img(cc, '') : ''; };
  const days = () => learned().flatMap(f => { const e = entry(f.cc); return [e.on, e.last].filter(Boolean); });

  /* ---------- drawings ---------- */
  async function loadArt() {
    if (art || artState === 'loading') return;
    artState = 'loading';
    try { const r = await fetch('flags.json'); if (!r.ok) throw new Error(r.status); art = await r.json(); artState = ''; }
    catch (e) { artState = 'failed'; }
    ctx.render();
  }
  const src = cc => 'data:image/svg+xml,' + encodeURIComponent(art[cc]).replace(/'/g, '%27');
  const img = (cc, alt) => `<img src="${src(cc)}" alt="${ctx.esc(alt)}">`;

  /* ---------- reading what you typed ---------- */
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z ]+/g, ' ').replace(/\bst\b/g, 'saint').replace(/^\s*the\s+/, '').replace(/\s+/g, ' ').trim();
  const NAMES = LIST.flatMap(f => [f.name, ...f.also].map(n => ({cc: f.cc, n: norm(n)})));
  function typo(a, b) { // edit distance, where swapping two neighbours counts as one slip
    const d = Array.from({length: a.length + 1}, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function read(text) { // → country code, or null when it isn't clearly one country
    const t = norm(text); if (!t) return null;
    const exact = NAMES.find(x => x.n === t); if (exact) return exact.cc;
    if (t.length < 4) return null;
    const near = NAMES.map(x => ({cc: x.cc, d: typo(t, x.n), max: x.n.length > 7 ? 2 : 1})).filter(x => x.d <= x.max).sort((a, b) => a.d - b.d);
    if (!near.length || near.some(x => x.d === near[0].d && x.cc !== near[0].cc)) return null;
    return near[0].cc;
  }
  function suggest(text) {
    const t = norm(text); if (t.length < 2) return [];
    const hit = [...NAMES.filter(x => x.n.startsWith(t)), ...NAMES.filter(x => x.n.includes(' ' + t))];
    return [...new Set(hit.map(x => x.cc))].slice(0, 3);
  }

  /* ---------- screens ---------- */
  const ask = (cc, kind, more) => ({cc, kind, typed: '', hint: 0, note: '', phase: 'ask', ...more});
  function current() {
    if (ui) return ui;
    if (drill) return drill.i < drill.queue.length ? (ui = ask(drill.queue[drill.i], 'drill')) : null;
    const p = plan();
    if (p.first.length) return (ui = ask(p.first[0], 'first'));
    if (p.old.length) return (ui = ask(p.old[0], 'old'));
    return null;
  }
  // for the Daily Page: a question still on screen, and the flag met today
  const busy = () => !!ui;
  const todays = () => { const f = ctx.ready() && plan().todays; return f && art ? {name: f.name, img: img(f.cc, ''), html: card(f)} : null; };
  const quizzing = () => !!(ctx && ctx.ready() && art && (current() || drill || plan().next));

  function view(m) {
    if (!ctx.ready()) { m.innerHTML = '<p class="empty">Finding your flags…</p>'; return; }
    if (!art) {
      if (artState !== 'failed') { m.innerHTML = '<p class="empty">Unrolling the flags…</p>'; loadArt(); }
      else m.innerHTML = '<div class="empty"><p>The flags haven\'t downloaded to this device yet. Connect to the internet once and they\'ll work offline after that.</p><button class="btn" data-flag="retry">Try again</button></div>';
      return;
    }
    const q = current();
    if (q) return q.phase === 'ask' ? vAsk(m, q) : vAnswer(m, q);
    if (drill) return vDrillEnd(m);
    const p = plan();
    if (p.next) return vNew(m, p.next, p.count);
    vDone(m, p);
  }

  function label(q) {
    if (q.kind === 'drill') return `Practice · ${drill.i + 1} of ${drill.queue.length}`;
    if (q.kind === 'old') return 'Throwback';
    const e = entry(q.cc);
    return e.last ? 'One more try at this one' : e.on === ctx.addDays(ctx.today(), -1) ? 'Yesterday\'s flag' : 'Your last new flag';
  }
  function vAsk(m, q) {
    const f = BY.get(q.cc), e = ctx.esc;
    const clue = q.hint ? `<p class="fl-clue">It's in <b>${e(f.area)}</b> and starts with <b>${e(norm(f.name)[0].toUpperCase())}</b>.</p>` : '';
    m.innerHTML = `<section class="fl">
    <p class="fl-kicker">${e(label(q))}</p>
    <h1>Which country is this?</h1>
    <div class="fl-flag">${img(q.cc, 'The flag to name')}</div>
    <p class="fl-note" role="status">${e(q.note)}</p>
    ${q.hint > 1 ? `<div class="fl-choices">${q.choices.map(c => `<button class="btn ghost" data-flag="pick" data-cc="${c}">${e(BY.get(c).name)}</button>`).join('')}</div>`
    : `${clue}<form id="flForm" autocomplete="off"><input type="text" id="flIn" aria-label="Country name" placeholder="Type the country" value="${e(q.typed)}" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="go"><button class="btn">Check</button></form>
    <div class="fl-sug" id="flSug"></div>`}
    <div class="fl-help">${q.hint < 2 ? `<button class="link" data-flag="hint">${q.hint ? 'Give me 4 choices' : 'Give me a hint'}</button>` : '<span></span>'}<button class="link" data-flag="forgot">I forgot</button></div>
    ${q.kind === 'drill' ? '<p style="text-align:center"><button class="link small" data-flag="stop">Stop practicing</button></p>' : ''}
    </section>`;
    const inp = $('flIn'); if (!inp) return;
    const sug = () => { $('flSug').innerHTML = suggest(inp.value).map(c => `<button type="button" class="chip" data-flag="pick" data-cc="${c}">${e(BY.get(c).name)}</button>`).join(''); };
    inp.addEventListener('input', () => { q.typed = inp.value; sug(); }); sug();
    $('flForm').addEventListener('submit', ev => { ev.preventDefault(); if (!norm(inp.value)) return; const cc = read(inp.value); if (cc) answer(cc); else { q.note = 'I don\'t know that country. Check the spelling?'; redo(); } });
    if (matchMedia('(pointer: fine)').matches) inp.focus();
  }
  function redo() { ctx.render(); const i = $('flIn'); if (i) { i.focus(); i.select(); } }

  function answer(cc) {
    const q = ui; if (!q || q.phase !== 'ask') return;
    if (cc === q.cc) {
      q.phase = 'right';
      if (q.kind === 'drill') { if (!q.missed) drill.score++; }
      else record(q.cc, q.kind, !q.missed);
      if (document.activeElement) document.activeElement.blur();
      ctx.render(); scrollTo(0, 0); return;
    }
    if (twins(cc, q.cc)) { q.note = `So close! ${BY.get(cc).name} looks almost exactly the same. Which country is its twin?`; q.typed = ''; redo(); return; }
    q.wrong = (q.wrong || 0) + 1; q.typed = '';
    if (q.wrong >= 3 || q.hint > 1) { forgot(); return; }
    q.note = `Not ${BY.get(cc).name}. ${q.hint ? 'One more go.' : 'Here\'s a hint.'}`; q.hint = 1; redo();
  }
  function hint() {
    const q = ui; q.hint++; q.note = '';
    if (q.hint === 2) { const f = BY.get(q.cc); q.choices = ctx.shuffle([q.cc, ...ctx.shuffle(LIST.filter(x => x.area === f.area && x.cc !== q.cc && !twins(x.cc, q.cc))).slice(0, 3).map(x => x.cc)]); }
    ctx.render();
  }
  function forgot() {
    const q = ui; q.phase = 'shown'; q.missed = true;
    if (q.kind === 'old') record(q.cc, 'old', false); // yesterday's flag is saved once you've named it
    if (document.activeElement) document.activeElement.blur();
    ctx.render(); scrollTo(0, 0);
  }
  const CHEERS = ['Yes!', 'Got it.', 'Nailed it.', 'Locked in.', 'That\'s the one.'];
  function vAnswer(m, q) {
    const f = BY.get(q.cc), right = q.phase === 'right', e = ctx.esc;
    q.cheer = q.cheer || CHEERS[Math.floor(Math.random() * CHEERS.length)];
    const retry = !right && q.kind === 'first';
    const p = right && q.kind === 'first' ? plan() : null;
    const next = retry ? 'Hide it and let me name it' : p && !p.first.length && !p.old.length && p.next ? 'Unlock today\'s flag' : 'Next';
    const when = q.kind === 'drill' ? '' : q.missed ? (retry ? 'No big deal. Read it once, then name it to unlock today\'s.' : 'It\'ll come back tomorrow so it sticks.') : `You'll see it again in ${GAPS[entry(q.cc).step]} days.`;
    m.innerHTML = `<section class="fl ${right ? 'is-right' : ''}"><p class="fl-kicker">${right ? e(q.missed ? 'There it is.' : q.cheer) : 'It\'s this one'}</p>
    ${card(f)}<p class="small muted" style="text-align:center">${e(when)}</p>
    <button class="btn wide" data-flag="next">${next}</button></section>`;
  }
  function next() {
    const q = ui; if (!q) return;
    if (q.phase === 'shown' && q.kind === 'first') ui = ask(q.cc, 'first', {missed: true});
    else { ui = null; if (q.kind === 'drill') drill.i++; }
    ctx.render(); scrollTo(0, 0);
  }
  const card = f => `<div class="fl-flag big">${img(f.cc, 'Flag of ' + f.name)}</div><h1 class="fl-name">${ctx.esc(f.name)}</h1><p class="fl-where">${ctx.esc(f.cap)} · ${ctx.esc(f.area)}</p><p class="fl-hook">${ctx.esc(f.hook)}</p>`;

  function vNew(m, f, count) {
    m.innerHTML = `<section class="fl is-new"><p class="fl-kicker">Today's new flag · No. ${count + 1}</p>${card(f)}
    <button class="btn wide" data-flag="learn" data-cc="${f.cc}">Got it. Quiz me tomorrow</button>
    <p style="text-align:center;margin-top:12px"><button class="link" data-flag="knew" data-cc="${f.cc}">I already knew this one, show me another</button></p></section>`;
  }
  function vDone(m, p) {
    const got = learned(), e = ctx.esc, f = p.todays;
    const groups = AREAS.map(a => ({a, all: LIST.filter(x => x.area === a).length, mine: got.filter(x => x.area === a)})).filter(g => g.mine.length);
    m.innerHTML = `    ${f ? `<button class="box hl fl-today" data-flag="open" data-cc="${f.cc}">${img(f.cc, '')}<span><b>${e(f.name)}</b><span class="small muted">Today's flag. Tomorrow, name it to unlock the next one.</span></span></button>`
        : `<div class="box hl">${p.count >= LIST.length ? 'You\'ve met every flag in the world. They\'ll keep coming back so you don\'t lose them.' : 'All done for today.'}</div>`}
    <p class="fl-count"><b>${p.count}</b> of ${LIST.length} countries</p>
    <div class="progress"><i style="width:${100 * p.count / LIST.length}%"></i></div>
    ${got.length > 2 ? '<button class="btn plain wide" data-flag="drill">Practice the ones you have</button>' : ''}
    ${groups.map(g => `<h2>${e(g.a)} <span class="muted small">${g.mine.length} of ${g.all}</span></h2><div class="fl-grid">${g.mine.map(x => `<button data-flag="open" data-cc="${x.cc}">${img(x.cc, '')}<span>${e(x.name)}</span></button>`).join('')}</div>`).join('')}`;
  }
  function vDrillEnd(m) {
    m.innerHTML = `<section class="fl"><p class="fl-kicker">Practice</p><h1>${drill.score} of ${drill.queue.length}</h1><p class="muted">${drill.score === drill.queue.length ? 'Every single one.' : 'The ones you missed will come around again.'}</p>
    <button class="btn wide" data-flag="drill">Go again</button><p style="text-align:center;margin-top:12px"><button class="link" data-flag="stop">Back to your flags</button></p></section>`;
  }
  function open(cc) {
    ctx.openSheet(`<div class="row"><span class="grow"></span><button class="icon" data-act="close" aria-label="Close">✕</button></div><section class="fl">${card(BY.get(cc))}</section>`);
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-flag]'); if (!b || !ctx) return;
    const cc = b.dataset.cc, t = ctx.today();
    switch (b.dataset.flag) {
      case 'retry': artState = ''; ctx.render(); break;
      case 'pick': answer(cc); break;
      case 'hint': hint(); break;
      case 'forgot': forgot(); break;
      case 'next': next(); break;
      case 'learn': if (!plan().todays) save(cc, {on: t, step: 0, due: ctx.addDays(t, 1)}); ctx.render(); scrollTo(0, 0); break;
      case 'knew': save(cc, {on: t, step: 2, due: ctx.addDays(t, GAPS[2]), knew: true}); ctx.render(); scrollTo(0, 0); break;
      case 'drill': ui = null; drill = {queue: ctx.shuffle(learned().map(f => f.cc)).slice(0, 10), i: 0, score: 0}; ctx.render(); scrollTo(0, 0); break;
      case 'stop': ui = null; drill = null; ctx.render(); scrollTo(0, 0); break;
      case 'open': open(cc); break;
    }
  });

  // leave a half-finished practice or an answered question behind when you come back to the tab
  const enter = () => { drill = null; if (ui && (ui.kind === 'drill' || ui.phase === 'right' || ui.kind === 'old' && ui.phase === 'shown')) ui = null; };
  // a synced change from another device may already have answered the question on screen
  const refresh = () => { if (ui && ui.phase === 'ask' && ui.kind !== 'drill') { const e = entry(ui.cc); if (!e || e.due > ctx.today()) ui = null; } };
  return {init: c => { ctx = c; }, view, status, days, peek, preload: loadArt, quizzing, busy, todays, enter, refresh, read};
})();
