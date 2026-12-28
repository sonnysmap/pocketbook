// Dinner with a Thinker. Someone stays for seven dinners, one idea a night, then drops by at wider and wider gaps to see what stuck.
// It happens inside today's page (daily.js). Missed nights just wait: a night only counts once you've had it.
// Progress lives in pb_meta:
//   guest-<id> {picked: day, nights: [day, …], left: day they were sent home, visits: [{day, asked: [{n: night, got: 'yes' | 'some' | 'no'}]}]}
//   table {off: day dinners start again, skips}
window.PBGuests = (() => {
  const LIST = window.PB_GUESTS || [], A = window.PBArt;
  const NIGHTS = 7, ASKS = 2, GAPS = [3, 10, 30, 90, 180]; // days before each visit, counted from the one before. The last gap repeats
  let ctx = null;

  const rec = g => ctx.meta.get('guest-' + g.id) || {}, nights = g => rec(g).nights || [], visits = g => rec(g).visits || [];
  const save = (g, f) => ctx.save('guest-' + g.id, {...rec(g), ...f});
  const last = a => a[a.length - 1];
  const came = g => !!rec(g).picked, byPick = (a, b) => rec(a).picked < rec(b).picked ? -1 : 1;
  const cardId = (g, n) => 'g-' + g.id + '-' + n;

  /* ---------- who's here ---------- */
  function options() { // three to choose from: one you've probably heard of, two you probably haven't. Whoever you pass on comes round again
    const table = ctx.meta.get('table') || {}, left = LIST.filter(g => !came(g)), turn = LIST.length - left.length + (table.skips || 0);
    const from = (list, i, n) => list.map((_, k) => list[(i + k) % list.length]).slice(0, n);
    const some = [...from(left.filter(g => g.known), turn, 1), ...from(left.filter(g => !g.known), turn * 2, 2)];
    return [...some, ...left.filter(g => !some.includes(g))].slice(0, 3);
  }
  function dinner() { // {g: guest, n: night, done} | {pick: three guests} | null when it's an ordinary idea day
    const t = ctx.today(), had = LIST.find(g => last(nights(g)) === t);
    if (had) return {g: had, n: nights(had).length - 1, done: true};
    if (ctx.ideaToday()) return null; // today already had its new idea
    const g = LIST.filter(g => came(g) && !rec(g).left && nights(g).length < NIGHTS).sort(byPick)[0];
    if (g) return {g, n: nights(g).length, done: false};
    if ((ctx.meta.get('table') || {}).off > t) return null;
    const pick = options(); return pick.length ? {pick, done: false} : null;
  }
  const nextVisit = g => nights(g).length < NIGHTS ? null : ctx.addDays(visits(g).length ? last(visits(g)).day : last(nights(g)), GAPS[Math.min(visits(g).length, GAPS.length - 1)]);
  function visit() { // {g, asked, done}: at most one a day, whoever has waited longest
    const t = ctx.today(), now = LIST.find(g => (last(visits(g)) || {}).day === t);
    if (now) { const asked = last(visits(now)).asked; return {g: now, asked, done: asked.length >= ASKS}; }
    if (ctx.recalled()) return null;
    const due = LIST.filter(g => nextVisit(g) && nextVisit(g) <= t).sort((a, b) => nextVisit(a) < nextVisit(b) ? -1 : 1);
    return due.length ? {g: due[0], asked: [], done: false} : null;
  }
  function question(v) { // what slipped last time first, then what hasn't come up yet, then what's been longest
    const now = new Set(v.asked.map(a => a.n)), rank = {no: 0, none: 1, some: 2, yes: 3};
    const all = v.g.nights.map((_, n) => { const got = 'none', o = {n, got, at: -1}; visits(v.g).forEach((x, at) => x.asked.forEach(a => { if (a.n === n) { o.got = a.got; o.at = at; } })); return o; });
    return all.filter(o => !now.has(o.n)).sort((a, b) => rank[a.got] - rank[b.got] || a.at - b.at || a.n - b.n)[0].n;
  }
  const met = () => LIST.filter(g => nights(g).length).length;
  const days = () => LIST.flatMap(g => [...nights(g), ...visits(g).map(v => v.day)]);
  const fresh = id => LIST.some(g => nights(g).some((d, n) => cardId(g, n) === id && d >= ctx.addDays(ctx.today(), -6))); // cards kept this week aren't memories yet
  function lead() {
    const d = dinner(); if (!d) return null;
    if (d.pick) return {id: 'pick', part: 'dinner', title: 'Who\'s coming to dinner?', hook: 'Three thinkers are free this week. You pick one.'};
    const x = d.g.nights[d.n]; return {id: d.g.id + d.n, part: 'dinner', title: x.title, hook: x.hook};
  }

  /* ---------- the plate: what they brought, and a star on the rim for each night ---------- */
  const FOOD = {
    juana: '<path fill="#fff" stroke="#d9cdb2" stroke-width="1" d="M37 47c3-11 13-9 19-13 8-5 17-1 20 6 3 6 11 8 10 17-1 8-8 9-11 16-4 9-14 9-21 6-6-2-14 1-19-6-5-8-1-16 2-26z"/><circle cx="60" cy="58" r="12" fill="#f2b22c"/><path d="M52 54a9 9 0 0 1 8-5" fill="none" stroke="#ffe27a" stroke-width="3" stroke-linecap="round"/>',
    mozi: '<path fill="#b93a2b" d="M33 47c-3 9-3 19 0 28 8 9 46 9 54 0 3-9 3-19 0-28z"/><path fill="none" stroke="#ffe27a" stroke-width="2.500" stroke-dasharray="0 7" stroke-linecap="round" d="M34 53c9 8 43 8 52 0M34 74c9 8 43 8 52 0"/><ellipse cx="60" cy="46" rx="27" ry="10.500" fill="#f3e3bf" stroke="#1b1712" stroke-width="2"/><path stroke="#6b4526" stroke-width="3.500" stroke-linecap="round" d="M51 45 79 27M66 47 90 33"/><circle cx="51" cy="45" r="3.500" fill="#6b4526"/><circle cx="66" cy="47" r="3.500" fill="#6b4526"/>',
    camus: '<circle cx="60" cy="60" r="27" fill="#a9652f"/><g fill="none" stroke="#5f3414" stroke-width="2"><path d="M34 52c17-6 35-6 52 0M34 68c17 6 35 6 52 0M52 34.500c-3 5-3 10-2 14M68 34.500c3 5 3 10 2 14M52 85.500c-3-5-3-10-2-14M68 85.500c3-5 3-10 2-14"/></g><path stroke="#f3e3bf" stroke-width="2" stroke-linecap="round" d="M50 60h20M53 57v6M57.700 57v6M62.300 57v6M67 57v6"/>',
    khaldun: '<g fill="none" stroke-linecap="round"><g stroke="#8a6530" stroke-width="9"><circle cx="58" cy="60" r="24"/><circle cx="58" cy="60" r="14"/><path d="M82 60c0 14 3 20 11 22"/></g><g stroke="#dcb873" stroke-width="6"><circle cx="58" cy="60" r="24"/><circle cx="58" cy="60" r="14"/><path d="M82 60c0 14 3 20 11 22"/></g><g stroke="#8a6530" stroke-width="6" stroke-dasharray="1.200 5" stroke-linecap="butt"><circle cx="58" cy="60" r="24"/><circle cx="58" cy="60" r="14"/></g></g>',
    midgley: '<path fill="none" stroke="#5b6b78" stroke-width="17" d="M32 47h26a14 14 0 0 1 14 14v13"/><path fill="none" stroke="#93a6b3" stroke-width="7" d="M32 44h27a16 16 0 0 1 16 16v14"/><g fill="#3d4a55"><rect x="29" y="35" width="8" height="24" rx="2"/><rect x="60" y="68" width="24" height="8" rx="2"/></g><path fill="#2f7fc4" d="M72 80c4 5 5.500 7 5.500 9.500a5.500 5.500 0 0 1-11 0C66.500 87 68 85 72 80z"/>',
    achebe: '<path fill="#a8405a" d="M58 32c-15 1-25 13-24 28 1 14 11 25 24 27 2-18 2-37 0-55z"/><path fill="#c9607a" d="M63 32c14 2 24 13 24 28-1 14-11 25-24 27-2-18-2-37 0-55z"/><g fill="none" stroke="#7a2740" stroke-width="2" stroke-linecap="round"><path d="M57 60c-8-1-15 1-20 5M64 58c8 0 15 3 20 8"/><path d="M44 44c3-3 6-4 9-5M69 40c4 1 7 3 9 6" stroke="#f0b3c0"/></g>',
    dogen: '<path fill="#f0e2c4" stroke="#b89a68" stroke-width="1.500" d="M50 56c2 10 1 18-2 25 5 4 15 4 19 0-3-7-4-15-2-25z"/><path fill="#6b4526" d="M31 57c1-15 13-25 28-25s26 10 27 25c-9 6-46 6-55 0z"/><g fill="none" stroke="#c99a63" stroke-width="2.500" stroke-linecap="round"><path d="M53 41l6 6 7-7M42 51l5-5M72 45l5 5"/></g><path fill="#f0e2c4" stroke="#b89a68" stroke-width="1.500" d="M80 72c1 5 0 9-1 12 3 2 7 2 9 0-1-3-2-7-1-12z"/><path fill="#8a5c34" d="M71 73c1-8 6-12 13-12s11 4 12 12c-5 3-20 3-25 0z"/>',
    beauvoir: '<path fill="#1d6a63" d="M53 34h14v15c11 4 18 12 18 22 0 9-8 14-25 14s-25-5-25-14c0-10 7-18 18-22z"/><path fill="#7fd0b8" d="M38 67c7-4 14 3 22 0s15-3 22 0c1 1 1 3 1 4 0 7-7 12-23 12s-23-5-23-12z"/><path fill="none" stroke="#c9efe2" stroke-width="3" stroke-linecap="round" d="M44 62c2-4 6-7 10-8"/><rect x="50" y="26" width="20" height="10" rx="3" fill="#a9652f"/><g fill="#fff"><circle cx="54" cy="76" r="2"/><circle cx="66" cy="73" r="2.500"/><circle cx="60" cy="80" r="1.500"/></g>',
    glissant: '<g transform="rotate(-8 60 60)"><path fill="#1b1712" d="M44 40h32v40H44z"/><g fill="#f3e3bf"><path d="M44 40l4 3v34l-4 3zM52 40l4 3v34l-4 3zM60 40l4 3v34l-4 3zM68 40l4 3v34l-4 3z"/></g><rect x="30" y="37" width="15" height="46" rx="4" fill="#b93a2b"/><rect x="75" y="37" width="15" height="46" rx="4" fill="#b93a2b"/><g fill="#ffe27a"><circle cx="37.500" cy="46" r="2.500"/><circle cx="37.500" cy="55" r="2.500"/><circle cx="37.500" cy="64" r="2.500"/><circle cx="37.500" cy="73" r="2.500"/></g><g fill="#fbf6ea"><path d="M79 42h8v5h-8zM79 50h8v5h-8zM79 58h8v5h-8zM79 66h8v5h-8zM79 74h8v5h-8z"/></g></g>',
  };
  function plate(g, lit, now) { // lit: nights eaten, now: the one on the table (it twinkles)
    const rim = lit == null ? '' : g.nights.map((_, i) => {
      const a = (i * 360 / NIGHTS - 90) * Math.PI / 180, x = 60 + 50.5 * Math.cos(a), y = 60 + 50.5 * Math.sin(a), r = 5.6, s = r * .3;
      return `<path class="${i < lit ? 'lit' : ''} ${i === now ? 'now' : ''}" d="M${x} ${y - r}L${x + s} ${y - s} ${x + r} ${y} ${x + s} ${y + s} ${x} ${y + r} ${x - s} ${y + s} ${x - r} ${y} ${x - s} ${y - s}z"/>`;
    }).join('');
    return `<svg class="plate" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="59" fill="#fbf6ea"/><circle cx="60" cy="60" r="42" fill="#f1e9d7"/><circle cx="60" cy="60" r="42" fill="none" stroke="#dccfb2" stroke-width="1.500"/>${FOOD[g.id] || ''}<g class="rim">${rim}</g></svg>`;
  }

  /* ---------- screens ---------- */
  const more = s => `<p><a class="link" href="${ctx.esc(s.src)}" target="_blank" rel="noopener">Where this comes from</a></p>`;
  const inDays = d => { const [a, b] = [ctx.today(), d].map(s => { const [y, m, x] = s.split('-').map(Number); return Date.UTC(y, m - 1, x); }), n = Math.round((b - a) / 864e5); return n < 1 ? 'next time you open your page' : n === 1 ? 'tomorrow' : n < 60 ? 'in ' + n + ' days' : 'in ' + Math.round(n / 30) + ' months'; };

  function vDinner(m, ui, nextBtn) {
    const d = dinner(), e = ctx.esc;
    if (d.pick) {
      m.innerHTML = `<h1 class="dp-title">Who's coming to dinner?</h1><p class="dp-text">They stay for seven dinners and bring one idea to each. If you miss a night, they wait.</p>
      <div class="table">${d.pick.map(g => `<button class="seat" data-daily="invite" data-guest="${g.id}">${plate(g)}<span><b>${e(g.name)}</b><small>${e(g.when)}</small><em>${e(g.line)}</em></span></button>`).join('')}</div>
      <p class="dp-all"><button class="link" data-daily="nobody">Nobody this week, just the daily ideas</button></p>`;
      return;
    }
    const {g, n, done} = d, x = g.nights[n], kept = ctx.cards.has(cardId(g, n)), next = done && n === NIGHTS - 1 && nextVisit(g);
    m.innerHTML = `<article class="table one"><button class="host" data-daily="guest" data-guest="${g.id}" aria-label="${e(g.name)}, dinner ${n + 1} of ${NIGHTS}. See the whole week">${plate(g, n + 1, n)}<span><b>${e(g.name)}</b><small>Dinner ${n + 1} of ${NIGHTS}</small></span></button>
      <h1>${e(x.title)}</h1><p class="dp-hook">${e(x.hook)}</p></article>
    <p class="dp-text">${e(x.body)}</p>
    <div class="where"><b>Where it comes up</b>${e(x.where)}</div>${more(x)}
    ${n === NIGHTS - 1 ? `<p class="dp-then">That's the last dinner. ${e(g.short)} drops by again ${next ? inDays(next) : 'in ' + GAPS[0] + ' days'} to see what stuck.</p>` : ''}
    <div class="dock">${done ? (kept ? '' : `<p class="dp-then"><button class="link" data-daily="serve">Keep this one as a card</button></p>`) + nextBtn()
      : `<div class="dp-two"><button class="btn plain" data-daily="serve">Keep it</button><button class="btn" data-daily="ate">${nextBtn().replace(/<[^>]+>/g, '')}</button></div>`}</div>`;
  }
  function ate() { const d = dinner(); if (d && d.g && !d.done) save(d.g, {nights: [...nights(d.g), ctx.today()]}); }
  function serve() { // keep tonight's idea as a card in Ideas
    const d = dinner(); if (!d || !d.g) return;
    const x = d.g.nights[d.n], id = cardId(d.g, d.n), at = Date.now();
    ate();
    ctx.saveCard({id, deck: 'ideas', front: x.title, back: x.hook + '\n' + x.body, where: x.where, tags: ['Philosophy', d.g.name], links: [], created: at, order: at, due: ctx.addDays(ctx.today(), 1)});
    ctx.flash('Kept in Ideas. It comes up in review tomorrow.', () => { ctx.dropCard(id); ctx.render(); });
  }

  const GOT = {yes: ['Had it', 3], some: ['Sort of', 2], no: ['Blanked', 1]};
  function vVisit(m, ui, nextBtn) {
    const v = visit(), e = ctx.esc, g = v.g;
    const head = s => `<div class="caller">${plate(g, NIGHTS)}<p><b>${e(g.short)} is back</b>${s}</p></div>`;
    if (v.done) {
      m.innerHTML = `${head(`Next visit ${inDays(nextVisit(g))}`)}${v.asked.map(a => `<details class="why"><summary><span>${e(g.nights[a.n].title)}<small>${GOT[a.got][0]}</small></span></summary><p>${e(g.nights[a.n].hook)} ${e(g.nights[a.n].body)}</p></details>`).join('')}<div class="dock">${nextBtn()}</div>`;
      return;
    }
    const n = question(v), x = g.nights[n], key = g.id + n;
    if (ui.vq !== key) { ui.vq = key; ui.vshown = false; ui.vtry = ''; }
    m.innerHTML = `${head(`Question ${v.asked.length + 1} of ${ASKS}`)}<article class="card ${ui.vshown ? 'shown' : ''}"><div class="front">${e(x.ask)}</div>
      ${ui.vshown ? `${ui.vtry.trim() ? `<div class="attempt"><b>You said</b>${e(ui.vtry)}</div>` : ''}<h2 class="ans">${e(x.title)}</h2><div class="back">${e(x.hook)}\n${e(x.body)}</div>` : ''}</article>
    <div class="dock">${ui.vshown ? `<div class="rate three">${['no', 'some', 'yes'].map((k, i) => `<button class="r${i + 1}" data-daily="recalled" data-got="${k}">${GOT[k][0]}</button>`).join('')}</div>`
      : `<label class="f" for="gTry">What do you remember?</label><textarea id="gTry" placeholder="Type it, or just say it out loud. Guessing counts.">${e(ui.vtry)}</textarea><button class="btn wide" data-daily="reveal">Show me</button>`}</div>`;
    const ta = document.getElementById('gTry'); if (ta) ta.addEventListener('input', () => { ui.vtry = ta.value; });
  }
  function recalled(got) {
    const v = visit(); if (!v || v.done) return;
    const old = visits(v.g).filter(x => x.day !== ctx.today());
    save(v.g, {visits: [...old, {day: ctx.today(), asked: [...v.asked, {n: question(v), got}]}]});
  }

  function rows(row) { // their lines on the "That's today's page" screen
    const d = dinner(), v = visit(), e = ctx.esc;
    return (d && d.g && d.done ? row('dinner', plate(d.g, d.n + 1), e(d.g.nights[d.n].title), `Dinner ${d.n + 1} of ${NIGHTS} with ${e(d.g.short)}`, 'p') : '')
      + (v && v.done ? row('visit', plate(v.g, NIGHTS), 'A visit from ' + e(v.g.short), `Back ${inDays(nextVisit(v.g))}`, 'p') : '');
  }

  /* ---------- sheets ---------- */
  function guestSheet(id) {
    const g = LIST.find(x => x.id === id), e = ctx.esc, n = nights(g).length, here = n < NIGHTS && !rec(g).left, next = nextVisit(g);
    ctx.openSheet(`<div class="caller big">${plate(g, n)}<p><b>${e(g.name)}</b>${e(g.when)}</p></div><p>${e(g.line)}</p>
    ${n ? g.nights.slice(0, n).map((x, i) => `<details class="why"><summary><span>${e(x.title)}<small>Dinner ${i + 1}, ${e(ctx.shortDate(nights(g)[i]))}</small></span></summary><p>${e(x.hook)} ${e(x.body)}</p>${more(x)}</details>`).join('') : ''}
    <p class="muted" style="margin-top:14px">${here ? (n ? `${NIGHTS - n} more dinner${NIGHTS - n === 1 ? '' : 's'} to go.` : 'Tonight is the first dinner.') : rec(g).left && n < NIGHTS ? 'Went home early.' : `Drops by again ${inDays(next)}.`}</p>
    ${here ? `<p><button class="link" data-daily="sendhome" data-guest="${g.id}">Send ${e(g.short)} home early</button></p>` : ''}
    ${met() > 1 ? '<p><button class="link" data-daily="guests">Everyone you\'ve had to dinner</button></p>' : ''}`);
  }
  function allSheet() {
    const e = ctx.esc, list = LIST.filter(g => nights(g).length).sort(byPick).reverse();
    ctx.openSheet(`<h2 style="margin-top:4px;padding-right:52px">Who's been to dinner</h2>${list.map(g => `<button class="dp-row p" data-daily="guest" data-guest="${g.id}"><span class="dp-pic">${plate(g, nights(g).length)}</span><span><b>${e(g.name)}</b><small>${nights(g).length} of ${NIGHTS} dinners</small></span></button>`).join('')}`);
  }

  function act(b, ui) { // true: only a sheet changed
    const g = LIST.find(x => x.id === b.dataset.guest), t = ctx.today();
    switch (b.dataset.daily) {
      case 'invite': if (!(dinner() || {}).pick) break; ctx.save('guest-' + g.id, {picked: t, nights: []}); ui.look = ui.fresh = true; ctx.flash(g.short + ' is staying the week', () => { ctx.save('guest-' + g.id, {picked: null, nights: []}); ui.part = 'dinner'; ui.look = true; ctx.render(); }); break;
      case 'nobody': { const was = ctx.meta.get('table') || {}; ui.part = ''; ui.look = false; ctx.save('table', {off: ctx.addDays(t, 7), skips: (was.skips || 0) + 1}); ctx.flash('Daily ideas for the next 7 days', () => { ctx.save('table', {off: null, skips: was.skips || 0}); ui.part = ''; ui.look = false; ctx.render(); }); break; }
      case 'ate': ui.part = ''; ui.look = false; ate(); break;
      case 'serve': ui.look = true; serve(); break;
      case 'reveal': ui.vshown = true; break;
      case 'recalled': ui.look = false; recalled(b.dataset.got); break;
      case 'guest': guestSheet(b.dataset.guest); return true;
      case 'guests': allSheet(); return true;
      case 'sendhome': ctx.closeSheet(); ui.part = ''; ui.look = false; save(g, {left: t}); ctx.flash(g.short + ' went home', () => { save(g, {left: null}); ui.part = ''; ui.look = false; ctx.render(); }); break;
    }
    return false;
  }
  return {init: c => { ctx = c; }, dinner, visit, vDinner, vVisit, rows, lead, days, met, fresh, act};
})();
