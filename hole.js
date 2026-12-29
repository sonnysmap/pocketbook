// The Rabbit Hole: start at a card in the book and keep falling into the next idea.
// Every idea is a page with holes cut through it. Pages you came through stay as frames around the one you're on.
// It's for wandering. Nothing in here is due, counted or finished.
// The map of ideas is hole-data.js. Keeping an idea makes a card and links it, reason included, to every related card in the book (card.links).
// Progress lives in pb_meta:
//   hole-<id> {day, at, path: [key, …] from the top to where you are, walked: [{from, to}, …] every step taken}
window.PBHole = (() => {
  const FIELDS = {history: 'History', mind: 'Psychology', thought: 'Philosophy', nature: 'Places & nature', words: 'Language', people: 'Society', science: 'Science', art: 'Art'};
  const TAGS = {Politics: 'people', Inventions: 'science', Music: 'art', Film: 'art', Culture: 'people', Nature: 'nature', Places: 'nature'};
  const FRAMES = 3, HOLES = 3; // frames drawn around the page, and ways on
  const IDEAS = new Map(), NEAR = new Map();
  (window.PB_HOLE_IDEAS || []).forEach(([key, title, field, pull, hook, body, where, src]) => IDEAS.set(key, {key, title, field, pull, hook, body, where, src, tag: FIELDS[field]}));
  Object.entries(window.PB_HOLE_KNOWN || {}).forEach(([key, [field, pull]]) => {
    const i = key.startsWith('d-') && (window.PB_IDEAS || []).find(x => 'd-' + x.id === key), s = !i && (window.PB_SEED || []).find(x => x.id === key);
    if (i) IDEAS.set(key, {...i, key, field, pull});
    else if (s) IDEAS.set(key, {key, field, pull, seed: s, where: s.where, tag: (s.tags || [])[0]});
  });
  (window.PB_HOLE_LINKS || []).forEach(([a, b, note]) => [[a, b], [b, a]].forEach(([x, y]) => { if (!NEAR.has(x)) NEAR.set(x, []); NEAR.get(x).push({key: y, note}); }));

  let ctx = null;
  let dive = null; // {id, path, walked, at: which page of the path is showing}
  let ways = new Map(), drop = false; // holes stay put while you're on a page, even after keeping it

  /* ---------- ideas and the cards they belong to ---------- */
  const norm = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function cardOf(key) { // the card for an idea, also when it was typed in by hand
    const c = ctx.cards.get(key), i = IDEAS.get(key); if (c || !i) return c || null;
    const name = norm(i.seed ? i.seed.front : i.title);
    return [...ctx.cards.values()].find(x => x.deck === 'ideas' && norm(x.front) === name) || null;
  }
  const keyOf = c => IDEAS.has(c.id) ? c.id : [...IDEAS.values()].map(i => i.key).find(k => norm(IDEAS.get(k).seed ? IDEAS.get(k).seed.front : IDEAS.get(k).title) === norm(c.front)) || c.id;
  function idea(key) {
    const i = IDEAS.get(key), c = cardOf(key); if (!i && !c) return null;
    const src = c || i.seed, tag = c && (c.tags || [])[0];
    const field = i ? i.field : Object.keys(FIELDS).find(f => FIELDS[f] === tag) || TAGS[tag] || (c.deck === 'quotes' ? 'thought' : c.deck === 'ideas' ? 'people' : 'art');
    const title = i && i.title || (src.deck === 'quotes' ? src.front : ctx.shortTitle(src));
    return {...i, key, field, title, card: c, pull: i ? i.pull : title, text: i && i.title ? null : src.back.replace(/^\s*[a-z]/, s => s.toUpperCase()), where: i ? i.where : c.where};
  }
  function near(key) { // the map's links, plus any the person made between their own cards
    const list = (NEAR.get(key) || []).slice(), c = cardOf(key);
    (c && c.links || []).forEach(l => { const o = ctx.cards.get(l.id), k = o && keyOf(o); if (k && k !== key && !list.some(x => x.key === k)) list.push({key: k, note: l.note}); });
    return list.filter(x => idea(x.key));
  }
  const dives = () => [...ctx.meta].filter(([k, v]) => k.startsWith('hole-') && v.path).map(([id, v]) => ({id, ...v})).sort((a, b) => b.at - a.at);
  const been = () => new Set(dives().flatMap(d => [d.path[0], ...(d.walked || []).map(w => w.to)]));

  /* ---------- where to start, and where to go next ---------- */
  const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 17);
  function start(not) { // a card that's already in the book, a different one each day. Ones not started from yet come first
    const used = new Set(dives().map(d => d.path[0])), all = [...IDEAS.keys()].filter(k => k !== not && cardOf(k) && near(k).length > 1);
    const fresh = all.filter(k => !used.has(k)), list = fresh.length ? fresh : all;
    return list[(not ? Math.floor(Math.random() * list.length) : hash(ctx.today()) % list.length)];
  }
  const resume = () => dives().find(d => d.day === ctx.today() && d.path.length > 1 && d.path.every(idea));
  function next() { // up to three holes: somewhere new first, then ideas not in the book, then a change of subject
    const path = dive.path.slice(0, dive.at + 1), id = path.join('>');
    if (!ways.has(id)) {
      const seen = been(), key = path[dive.at], onward = k => near(k).filter(x => !path.includes(x.key)).length;
      const rank = x => (seen.has(x.key) ? 4 : 0) + (cardOf(x.key) ? 1 : 0) + (onward(x.key) ? 0 : 2) + (IDEAS.has(key) && idea(x.key).field === idea(key).field ? .5 : 0);
      ways.set(id, near(key).filter(x => !path.includes(x.key)).sort((a, b) => rank(a) - rank(b) || hash(id + a.key) - hash(id + b.key)).slice(0, HOLES).map(x => x.key));
    }
    return ways.get(id).filter(idea);
  }
  function begin(key) { dive = {id: 'hole-' + Date.now().toString(36), path: [key], walked: [], at: 0}; ways = new Map(); }
  function enter(key) {
    const d = !key && resume();
    if (d) { dive = {id: d.id, path: d.path.slice(), walked: (d.walked || []).slice(), at: d.path.length - 1}; ways = new Map(); }
    else begin(key ? (ctx.cards.has(key) ? keyOf(ctx.cards.get(key)) : key) : start());
  }
  function at(id, hop) { // the Back button moved to another page of the hole
    if (!dive || dive.id !== id) { const d = dives().find(x => x.id === id); if (!d) return false; dive = {id, path: d.path.slice(), walked: (d.walked || []).slice(), at: 0}; ways = new Map(); }
    if (!(hop < dive.path.length)) return false;
    dive.at = hop; return true;
  }

  /* ---------- moving ---------- */
  function move(kind, x, y, r) { // falling opens the hole you tapped until it's the whole page. Climbing closes it again
    const show = () => { ctx.render(); scrollTo(0, 0); }, root = document.documentElement;
    if (!document.startViewTransition || ctx.calm() || document.hidden) { show(); return; }
    root.dataset.move = kind; root.style.setProperty('--hx', x + 'px'); root.style.setProperty('--hy', y + 'px'); root.style.setProperty('--hr', r + 'px');
    const t = document.startViewTransition(show); t.finished.catch(() => {}); t.ready.catch(() => {});
  }
  function fall(key, el) {
    const b = el.getBoundingClientRect(), from = dive.path[dive.at];
    dive.path = [...dive.path.slice(0, dive.at + 1), key]; dive.at++;
    if (!dive.walked.some(w => w.from === from && w.to === key)) dive.walked.push({from, to: key});
    ctx.save(dive.id, {day: ctx.today(), at: Date.now(), path: dive.path, walked: dive.walked});
    ctx.fell(dive.at);
    move('fall', b.left + b.width / 2, b.top + b.height / 2, b.width / 2);
  }
  const climbed = () => move('climb', innerWidth / 2, innerHeight * .72, 70);

  function keep() {
    const n = idea(dive.path[dive.at]); if (!n || n.card) return;
    const now = Date.now(), linked = near(n.key).map(x => ({c: cardOf(x.key), note: x.note})).filter(x => x.c);
    drop = true;
    ctx.saveCard({id: n.key, deck: 'ideas', front: n.seed ? n.seed.front : n.title, back: n.seed ? n.seed.back : n.hook + '\n' + n.body, where: n.where || '', tags: n.tag ? [n.tag] : [], links: [], created: now, order: now, due: ctx.addDays(ctx.today(), 1)});
    linked.forEach(x => ctx.linkCards(n.key, x.c.id, x.note));
    ctx.render(); drop = false;
    ctx.flash('Kept in Ideas' + (linked.length ? ', linked to ' + (linked.length === 1 ? ctx.shortTitle(linked[0].c) : linked.length + ' of your cards') : '') + '.', () => { linked.forEach(x => ctx.unlinkCards(n.key, x.c.id)); ctx.dropCard(n.key); ctx.render(); });
  }

  /* ---------- screens ---------- */
  function view(m) {
    const e = ctx.esc;
    if (!ctx.ready()) { m.innerHTML = '<p class="empty">Opening the hole…</p>'; return; }
    if (!dive || !idea(dive.path[dive.at])) { const k = start(); if (!k) { m.innerHTML = '<p class="empty">Add a few ideas to your book first, then come back.</p>'; return; } begin(k); ctx.swap(); }
    const n = idea(dive.path[dive.at]), up = dive.at && idea(dive.path[dive.at - 1]), why = up && near(n.key).find(x => x.key === up.key), out = next(), seen = been();
    document.getElementById('hcount').innerHTML = dive.at ? '<button class="climb" data-hole="out">Climb out</button>' : '';
    const holes = out.map(k => { const x = idea(k), old = seen.has(k); return `<button class="way f-${x.field} ${old ? 'old' : ''}" data-hole="fall" data-key="${e(k)}">${x.card ? '<i class="ribbon" aria-hidden="true"></i>' : ''}<span>${e(x.pull)}</span>${x.card || old ? `<i class="sr">${x.card ? ', in your book' : ''}${old ? ', been there' : ''}</i>` : ''}</button>`; }).join('');
    const page = `<article class="leaf now f-${n.field} ${n.card ? 'kept' : ''} ${drop ? 'drop' : ''}"><i class="ribbon" aria-hidden="true"></i>
      ${why && why.note ? `<p class="via">${e(why.note)}</p>` : ''}
      <h1 class="${n.title.length > 60 ? 'long' : ''}">${e(n.title)}</h1>
      ${n.text == null ? `<p class="dp-hook">${e(n.hook)}</p><p class="dp-text">${e(n.body)}</p>` : `<p class="dp-text own">${e(n.text)}</p>`}
      ${n.text == null && n.where ? `<p class="comes"><b>Where it comes up</b>${e(n.where)}</p>` : ''}
      <div class="leaf-do">${n.card ? `<button class="btn" data-act="view" data-id="${e(n.card.id)}">See your card</button>` : '<button class="btn" data-hole="keep">Keep it</button>'}${n.src ? `<a class="link" href="${e(n.src)}" target="_blank" rel="noopener">Read more</a>` : ''}</div>
      ${holes ? `<div class="ways n${out.length}">${holes}</div>` : `<div class="bottom"><h2>You hit the bottom</h2><p>Every way on from here goes through a page you've already read. Climb back up and take another hole, or drop in somewhere new.</p></div>`}
      ${!dive.at || !holes ? '<p class="else"><button class="link" data-hole="else">Start somewhere else</button></p>' : ''}</article>`;
    // the pages above: the last few as frames, anything older as a count on the outermost one
    const first = Math.max(0, dive.at - FRAMES);
    m.innerHTML = dive.path.slice(first, dive.at).map((k, i) => { const x = idea(k) || {title: '', field: 'people'}, more = !i && first; return `<div class="leaf f-${x.field}"><button class="leaf-top" data-hole="up" data-n="${first + i}"><b>${e(x.title)}</b>${more ? `<small>${more} more above</small>` : ''}</button>`; }).join('') + page + '</div>'.repeat(dive.at - first);
  }
  const mark = fields => `<span class="pit" aria-hidden="true">${fields.map(f => `<i class="f-${f}">`).join('')}${'</i>'.repeat(fields.length)}</span>`;
  function door() { // on Home, under everything that's actually for today
    if (!ctx.ready()) return '';
    const d = resume(), k = d ? d.path[d.path.length - 1] : start(), n = k && idea(k); if (!n) return '';
    const inside = near(k).map(x => idea(x.key).field).filter(f => f !== n.field);
    return `<button class="hole-door" data-go="hole" ${d ? '' : `data-key="${ctx.esc(k)}"`}>${mark([n.field, inside[0] || 'thought', inside.find(f => f !== inside[0]) || 'mind'])}<span><small>Rabbit hole</small><b>${ctx.esc(n.title)}</b><em>${d ? 'You stopped here. Keep falling' : 'Starts in your book. Who knows where it ends'}</em></span></button>`;
  }
  function from(c) { // on a card
    const k = keyOf(c), list = near(k); if (!list.length) return '';
    const fs = [...new Set(list.map(x => idea(x.key).field))];
    return `<button class="hole-door on-card" data-go="hole" data-key="${ctx.esc(c.id)}">${mark([idea(k).field, fs[0], fs[1] || 'mind'])}<span><b>Fall in from here</b><em>${ctx.esc(idea(list[0].key).pull)}</em></span></button>`;
  }

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-hole]'); if (!b || !dive) return;
    switch (b.dataset.hole) {
      case 'fall': fall(b.dataset.key, b); break;
      case 'up': history.go(+b.dataset.n - dive.at); break;
      case 'out': ctx.out(); break;
      case 'keep': keep(); break;
      case 'else': begin(start(dive.path[0])); ctx.swap(); ctx.render(); scrollTo(0, 0); break;
    }
  });

  return {init: c => { ctx = c; }, enter, view, at, climbed, door, from, near, keyOf, dive: () => dive && dive.id, hop: () => dive ? dive.at : 0,
    fresh: c => /^[hd]-/.test(c.id) && c.created > Date.now() - 7 * 864e5, // kept too recently to count as a memory
    days: () => dives().map(d => d.day), export: () => Object.fromEntries(dives().map(({id, ...d}) => [id.slice(5), d]))};
})();
