// The Daily Page: the day's flag, one new idea, one card recalled from the book, and a dilemma.
// While a thinker is staying for the week (guests.js), dinner takes the new idea's place. When an old guest drops by, their visit takes the recall's.
// Nothing here piles up. Whatever wasn't finished yesterday is simply what today offers.
// Progress lives in pb_meta:
//   idea-<id> {on: day seen, kept}      dil-<id> {log: [{day, side: 0 | 1, moved: the other side won them over}]}
//   page {day, old: card recalled that day, got: 'yes' | 'some' | 'no'}
window.PBDaily = (() => {
  const IDEAS = window.PB_IDEAS || [], DILS = window.PB_DILEMMAS || [];
  const F = window.PBFlags, A = window.PBArt, G = window.PBGuests;
  const AGAIN = 28; // days before a dilemma can come back
  let ctx = null;   // {cards, meta, ready, save, render, …} from app.js
  let ui = null;    // {day, part: the part on screen, look: they went back to it on purpose, old, shown, attempt, fresh: animate once}

  /* ---------- what's on today's page ---------- */
  const seen = id => ctx.meta.get('idea-' + id), log = id => (ctx.meta.get('dil-' + id) || {}).log || [];
  const lastOf = id => log(id)[log(id).length - 1];
  const norm = s => ' ' + String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]s?\b/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/^\s*the\s+/, '').trim() + ' ';
  const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 17);
  const cardId = i => 'd-' + i.id;
  function inBook(i) { const n = norm(i.title); return ctx.cards.has(cardId(i)) || [...ctx.cards.values()].some(c => c.deck === 'ideas' && norm(c.front).includes(n)); }
  function idea() {
    if (!ctx.ready() || G.dinner()) return null;
    return IDEAS.find(i => (seen(i.id) || {}).on === ctx.today()) || IDEAS.find(i => !seen(i.id) && !inBook(i)) || null;
  }
  const ideaToday = () => IDEAS.some(i => (seen(i.id) || {}).on === ctx.today());
  const page = () => { const p = ctx.meta.get('page'); return p && p.day === ctx.today() ? p : null; };
  function old() { // a card to pull from memory: one that's due if there is one, otherwise any. Nothing seen in the last week: Practice covers those
    const t = ctx.today(), p = page();
    if (p) return ctx.cards.get(p.old) || null;
    if (ui && ui.old && ctx.cards.has(ui.old)) return ctx.cards.get(ui.old);
    const recent = new Set(IDEAS.filter(i => (seen(i.id) || {}).on >= ctx.addDays(t, -1)).map(cardId)); // too new to be a memory
    const all = [...ctx.cards.values()].filter(c => c.back && c.back.length <= 700 && !(c.last > ctx.addDays(t, -7)) && !recent.has(c.id) && !G.fresh(c.id) && !window.PBHole.fresh(c)).sort((a, b) => a.id < b.id ? -1 : 1);
    const due = all.filter(c => c.due && c.due <= t).sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
    return due[0] || all[hash(t) % (all.length || 1)] || null;
  }
  function dilemma() {
    const t = ctx.today(), done = DILS.filter(d => log(d.id).length);
    const now = done.find(d => lastOf(d.id).day === t); if (now) return now;
    const byAge = [...done].sort((a, b) => lastOf(a.id).day < lastOf(b.id).day ? -1 : 1);
    const ready = byAge.filter(d => lastOf(d.id).day <= ctx.addDays(t, -AGAIN)), fresh = DILS.find(d => !log(d.id).length);
    const newest = byAge[byAge.length - 1], wasReturn = newest && log(newest.id).length > 1;
    return ready.length && (!fresh || !wasReturn) ? ready[0] : fresh || null; // old and new take turns while there are new ones
  }
  function parts() {
    const f = F.status(); if (!ctx.ready() || !f) return null;
    const i = idea(), dn = G.dinner(), v = G.visit(), o = !v && old(), d = dilemma(), t = ctx.today(), out = [{id: 'flag', name: 'Flag', left: 'your flag', done: f.what === 'done' && !(ui && ui.part === 'flag' && F.busy())}];
    if (i) out.push({id: 'idea', name: 'New idea', left: 'a new idea', done: !!seen(i.id)});
    if (dn) out.push({id: 'dinner', name: 'Dinner', left: dn.g ? 'dinner with ' + dn.g.short : 'a dinner guest to pick', done: dn.done});
    if (v) out.push({id: 'visit', name: 'Visit', left: 'a visit from ' + v.g.short, done: v.done});
    else if (o || page()) out.push({id: 'old', name: 'Recall', left: 'a card to recall', done: !!page()});
    if (d) out.push({id: 'dilemma', name: 'Dilemma', left: 'a dilemma', done: (lastOf(d.id) || {}).day === t});
    return out;
  }
  const join = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const cap = s => s.replace(/^./, c => c.toUpperCase());
  function status() {
    const p = parts(); if (!p) return null;
    const left = p.filter(x => !x.done), done = !left.length;
    return {done, started: left.length < p.length, line: done ? 'Done. Tap to look back at it.' : left.length === p.length ? cap(join(p.filter(x => x.id !== 'old' && x.id !== 'visit').map(x => x.left.replace('your', 'a').replace('a new', 'an')))) + '. About 2 min' : cap(join(left.map(x => x.left))) + ' to go'};
  }
  const days = () => [...ctx.meta].flatMap(([k, v]) => k.startsWith('idea-') ? [v.on] : k.startsWith('dil-') ? (v.log || []).map(l => l.day) : k === 'page' ? [v.day] : []).filter(Boolean).concat(G.days());
  const dump = () => { const of = p => Object.fromEntries([...ctx.meta].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), v])); return {ideas: of('idea-'), dilemmas: of('dil-'), guests: of('guest-')}; };

  /* ---------- screens ---------- */
  function enter(part) { F.enter(); ui = {day: ctx.today(), part: part || '', look: !!part}; }
  function view(m) {
    if (!ui || ui.day !== ctx.today()) enter(); // left open past midnight: turn to the new page
    const list = parts();
    if (!list) { m.innerHTML = '<p class="empty">Opening today\'s page…</p>'; return; }
    let now = list.find(x => x.id === ui.part);
    if (ui.part !== 'end' && (!now || now.done && !ui.look)) { const n = list.find(x => !x.done); ui.part = n ? n.id : 'end'; ui.look = false; ui.fresh = true; now = n; }
    if (ui.part === 'old' && !ui.old) ui.old = (old() || {}).id;
    m.innerHTML = `<nav class="dp-strip" aria-label="Parts of today's page">${list.map(x => `<button class="${x.done ? 'done' : ''} ${x === now ? 'now' : ''}" data-daily="part" data-part="${x.id}" ${x === now ? 'aria-current="step"' : ''}><span>${A.icon(x.done ? 'check' : x.id)}</span>${x.name}${x.done ? '<i class="sr">, done</i>' : ''}</button>`).join('')}</nav><div class="dp ${ui.fresh ? 'fresh' : ''}" id="dp"></div>`;
    ({flag: vFlag, idea: vIdea, dinner: (m, l) => G.vDinner(m, ui, () => nextBtn(l)), visit: (m, l) => G.vVisit(m, ui, () => nextBtn(l)), old: vOld, dilemma: vDilemma, end: vEnd})[ui.part](m.lastElementChild, list);
  }
  const nextBtn = list => { const n = list.find(x => !x.done && x.id !== ui.part); return `<button class="btn wide" data-daily="next">${n ? 'Next: ' + n.left : 'Finish the page'}</button>`; };

  function vFlag(m, list) {
    if (F.status().what !== 'done' || F.busy()) { F.view(m); return; }
    const f = F.todays();
    m.innerHTML = `<section class="fl"><p class="fl-kicker">Today's flag</p>${f ? f.html : '<p>Your flags are done for today.</p>'}${nextBtn(list)}</section>`;
  }

  function vIdea(m, list) {
    const i = idea(), s = seen(i.id), e = ctx.esc, kept = s && ctx.cards.has(cardId(i));
    m.innerHTML = `<article class="dp-idea ${kept ? 'kept' : ''} ${ui.drop ? 'drop' : ''}"><i class="ribbon" aria-hidden="true"></i>
      <p class="dp-kicker">${kept ? 'In your book now' : e(i.tag)}</p><h1>${e(i.title)}</h1><p class="dp-hook">${e(i.hook)}</p></article>
    <p class="dp-text">${e(i.body)}</p>
    <div class="where"><b>Where it comes up</b>${e(i.where)}</div>
    <p><a class="link" href="${e(i.src)}" target="_blank" rel="noopener">Read more about it</a></p>
    <div class="dock">${kept ? nextBtn(list) : `<div class="dp-two"><button class="btn plain" data-daily="${s ? 'next' : 'pass'}">${s ? 'Next' : 'Let it go'}</button><button class="btn" data-daily="keep">Keep it</button></div>`}</div>`;
  }
  function keep() {
    const i = idea(), t = ctx.today(), id = cardId(i);
    ui.look = ui.drop = true; // before saving: a save can redraw the page straight away
    ctx.save('idea-' + i.id, {on: t, kept: true});
    const at = Date.now();
    ctx.saveCard({id, deck: 'ideas', front: i.title, back: i.hook + '\n' + i.body, where: i.where, tags: [i.tag], links: [], created: at, order: at, due: ctx.addDays(t, 1)}); // first review tomorrow
    ctx.flash('Kept in Ideas. It comes up in review tomorrow.', () => { if (ui && ui.part === 'idea') ui.look = true; ctx.dropCard(id); ctx.save('idea-' + i.id, {on: t, kept: false}); ctx.render(); });
  }

  const GOT = {yes: ['Had it', 3], some: ['Sort of', 2], no: ['Blanked', 1]};
  function vOld(m, list) {
    const c = ctx.cards.get(ui.old), p = page(), e = ctx.esc;
    if (!c) { m.innerHTML = `<p class="empty">That card isn't in your book anymore.</p>${nextBtn(list)}`; return; }
    const open = ui.shown || p, art = open && A.forCard(c);
    m.innerHTML = `<article class="card ${c.deck === 'quotes' ? 'quote' : ''} ${open ? 'shown' : ''}">
      <p class="dp-kicker">${p ? 'From your book: ' + GOT[p.got][0].toLowerCase() : 'Already in your book. Do you still have it?'}</p>
      <div class="front ${c.front.length > 120 ? 'long' : ''}">${e(c.front)}</div>
      ${open ? `${(ui.attempt || '').trim() ? `<div class="attempt"><b>You said</b>${e(ui.attempt)}</div>` : ''}${art ? `<div class="card-art">${art}</div>` : ''}<div class="back">${e(c.back)}</div>${c.where ? `<div class="where"><b>Where it comes up</b>${e(c.where)}</div>` : ''}` : ''}</article>
    <div class="dock">${p ? nextBtn(list) : ui.shown ? `<div class="rate three">${['no', 'some', 'yes'].map((k, n) => `<button class="r${n + 1}" data-daily="got" data-got="${k}">${GOT[k][0]}</button>`).join('')}</div>`
      : `<label class="f" for="dpTry">${ctx.askFor(c)}</label><textarea id="dpTry" placeholder="Type it, or just say it out loud. Guessing counts.">${e(ui.attempt || '')}</textarea><button class="btn wide" data-daily="show">Show me</button>`}</div>`;
    const ta = document.getElementById('dpTry'); if (ta) ta.addEventListener('input', () => { ui.attempt = ta.value; });
  }
  function got(k) {
    const c = ctx.cards.get(ui.old); if (!c || page()) return;
    ctx.save('page', {day: ctx.today(), old: c.id, got: k}); ctx.patchCard(c.id, ctx.schedule(c, GOT[k][1])); ui.look = false;
  }

  const stance = l => l.moved ? 1 - l.side : l.side; // where they ended up
  function vDilemma(m, list) {
    const d = dilemma(), e = ctx.esc, l = lastOf(d.id), now = l && l.day === ctx.today() ? l : null, before = now ? log(d.id)[log(d.id).length - 2] : l;
    if (!now) {
      m.innerHTML = `<p class="dp-kicker">${before ? 'You\'ve stood here before. Pick again, then see what you said.' : 'Pick a door'}</p><h1 class="dp-title">${e(d.title)}</h1><p class="dp-text">${e(d.story)}</p>
      <div class="doors">${d.sides.map((s, i) => `<button class="door s${i}" data-daily="side" data-side="${i}"><span>${e(s.label)}</span></button>`).join('')}</div>`;
      return;
    }
    const mine = d.sides[now.side], other = d.sides[1 - now.side], then = before && stance(before);
    const more = s => `<a href="${e(s.src)}" target="_blank" rel="noopener">Read more</a>`;
    m.innerHTML = `<h1 class="dp-title">${e(d.title)}</h1>
    ${before ? `<p class="dp-then">On ${e(ctx.shortDate(before.day))} you ended up at <b>${e(d.sides[then].label)}</b>. ${then === now.side ? 'Same door today.' : 'Today you took the other door.'}</p>` : ''}
    <section class="verdict s${now.side} ${ui.enter ? 'enter' : ''}"><small>You picked</small><h2>${e(mine.label)}</h2><p><b>${e(mine.who)} is with you.</b> ${e(mine.why)}</p>${more(mine)}</section>
    <section class="against s${1 - now.side} ${ui.enter ? 'enter' : ''}"><small>The best case against you</small><p><b>${e(other.who)}, for "${e(other.label)}".</b> ${e(other.why)}</p>${more(other)}</section>
    <div class="dock still">${now.moved == null ? `<p class="dp-then">There's no wrong answer. Did that change your mind?</p><div class="dp-two even"><button class="btn plain" data-daily="moved" data-moved="1">Changed my mind</button><button class="btn" data-daily="moved" data-moved="0">Sticking with mine</button></div>`
      : `<p class="dp-then">${now.moved ? `You switched to <b>${e(other.label)}</b>.` : 'You stuck with it.'} <button class="link" data-daily="unmove">Change</button></p>${nextBtn(list)}`}</div>`;
  }
  function setLast(id, f) { const a = log(id).slice(); a[a.length - 1] = {...a[a.length - 1], ...f}; ctx.save('dil-' + id, {log: a}); }

  function vEnd(m, list) {
    const e = ctx.esc, f = F.todays(), i = idea(), p = page(), c = p && ctx.cards.get(p.old), d = dilemma(), l = d && lastOf(d.id), n = DILS.filter(x => log(x.id).length).length;
    const row = (part, art, title, sub, cls) => `<button class="dp-row ${cls || ''}" data-daily="part" data-part="${part}"><span class="dp-pic">${art}</span><span><b>${title}</b><small>${sub}</small></span></button>`;
    m.innerHTML = `<div class="dp-end"><h1>That's today's page</h1><p class="muted">The next one opens tomorrow. If you miss a day, it waits.</p>
    ${f ? row('flag', f.img, e(f.name), 'Tomorrow you name it to get the next one') : ''}
    ${i && seen(i.id) ? row('idea', A.icon('idea'), e(i.title), ctx.cards.has(cardId(i)) ? 'Kept in your book' : 'You let it go. Tap to keep it after all', 'n') : ''}
    ${G.rows(row)}
    ${c ? row('old', A.icon('old'), e(ctx.shortTitle(c)), GOT[p.got][0] + (c.due ? '. Back ' + (c.due <= ctx.today() ? 'in today\'s review' : 'on ' + e(ctx.shortDate(c.due))) : ''), 'g') : ''}
    ${l && l.day === ctx.today() ? row('dilemma', A.icon('dilemma'), e(d.title), 'You\'re at: ' + e(d.sides[stance(l)].label), 's' + stance(l)) : ''}
    <button class="btn wide" data-daily="leave">Done</button>
    ${n ? `<p class="dp-all"><button class="link" data-daily="sides">Every dilemma you've answered (${n})</button></p>` : ''}
    ${G.met() ? `<p class="dp-all"><button class="link" data-daily="guests">Everyone you've had to dinner (${G.met()})</button></p>` : ''}</div>`;
  }
  function sides() {
    const e = ctx.esc, list = DILS.filter(d => log(d.id).length).sort((a, b) => lastOf(a.id).day < lastOf(b.id).day ? 1 : -1);
    ctx.openSheet(`<h2 style="margin-top:4px;padding-right:52px">Where you stand</h2>${list.map(d => `<div class="dp-stand"><b>${e(d.title)}</b>${log(d.id).map(l => `<p class="s${stance(l)}"><i></i>${e(d.sides[stance(l)].label)}<small>${e(ctx.shortDate(l.day))}${l.moved ? ', after hearing ' + e(d.sides[1 - l.side].who) : ''}</small></p>`).join('')}</div>`).join('')}`);
  }

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-daily]'); if (!b || !ctx || !ctx.ready()) return;
    if (!ui || ui.day !== ctx.today()) { ctx.render(); return; }
    switch (b.dataset.daily) {
      case 'part': ui.part = b.dataset.part; ui.look = ui.fresh = true; break;
      case 'next': ui.part = ''; ui.look = false; break;
      case 'keep': keep(); break;
      case 'pass': ctx.save('idea-' + idea().id, {on: ctx.today(), kept: false}); ui.look = false; break;
      case 'show': ui.shown = true; break;
      case 'got': got(b.dataset.got); break;
      case 'side': { const d = dilemma(); if ((lastOf(d.id) || {}).day === ctx.today()) break; ui.look = ui.enter = true; ctx.save('dil-' + d.id, {log: [...log(d.id), {day: ctx.today(), side: +b.dataset.side}]}); break; }
      case 'moved': setLast(dilemma().id, {moved: b.dataset.moved === '1'}); ui.look = false; ui.part = ''; break;
      case 'unmove': ui.look = true; setLast(dilemma().id, {moved: null}); break;
      case 'sides': sides(); return;
      case 'leave': ctx.leave(); return;
      default: if (G.act(b, ui)) return; // it opened a sheet, so the page stays as it is
    }
    if (document.activeElement) document.activeElement.blur();
    ctx.render(); ui.drop = ui.enter = ui.fresh = false; scrollTo(0, 0);
  });

  // the headline on Home: tonight's dinner, or the new idea
  function lead() {
    const n = ctx.ready() && G.lead(); if (n) return n;
    const i = idea(); return i && {id: i.id, part: 'idea', title: i.title, hook: i.hook};
  }

  return {init: c => { ctx = c; G.init({...c, ideaToday, recalled: () => !!page()}); }, view, enter, lead, status, days, export: dump};
})();
