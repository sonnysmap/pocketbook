// The Passport: a night map where each country you can name fills in with its own flag.
// Nothing extra is saved. A country is lit once its flag has been named (or you already knew it), read from
// the same pb_meta/flag-<code> docs the flags use. Shapes are in map.json, the pages in passport-data.js.
window.PBPassport = (() => {
  const PAGES = window.PB_PASSPORT || {};
  const LIST = (window.PB_FLAGS || []).map(([cc, name, cap, area]) => ({cc, name, cap, area}));
  const BY = new Map(LIST.map(f => [f.cc, f]));
  const AREAS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const C = {sea: '#0b1024', land: '#26345f', edge: '#0b1024', soon: '#ffe27a', gold: '#ffe27a', other: '#1b2648'};

  let ctx = null;  // what flags.js was given, plus {svg(cc), art(), loadArt, img, plan}
  let map = null, mapState = ''; // '' | 'loading' | 'failed'
  let sel = null;  // what's picked: {cc} | {t: territory index} | {z: disputed place index}
  let big = null;  // the full map: it outlives redraws, so a sync doesn't throw you back to the start

  /* ---------- progress ---------- */
  const entry = cc => ctx.meta.get('flag-' + cc);
  const lit = cc => { const e = entry(cc); return !!e && (e.step >= 1 || !!e.knew); };
  const met = cc => { const e = entry(cc); return !!e && !lit(cc) && e.due > ctx.today(); }; // seen today, to be named tomorrow
  const known = () => LIST.filter(f => lit(f.cc));
  const newest = () => known().sort((a, b) => stamp(b.cc) < stamp(a.cc) ? -1 : 1)[0] || null;
  const stamp = cc => { const e = entry(cc); return e.on + ' ' + String(LIST.length - LIST.findIndex(f => f.cc === cc)).padStart(3, '0'); };
  function away(cc) { // how many new flags until this one
    const left = LIST.filter(f => !entry(f.cc)), i = left.findIndex(f => f.cc === cc);
    return i < 0 ? 0 : i + 1;
  }

  /* ---------- shapes and flags ---------- */
  async function load() {
    if (map || mapState === 'loading') return;
    mapState = 'loading';
    try {
      const r = await fetch('map.json'); if (!r.ok) throw new Error(r.status);
      const d = await r.json(), cut = o => { o.g = o.g.map(([a, b, c, e, p]) => ({b: [a, b, c, e], p: new Path2D(p)})); return o; };
      Object.values(d.c).forEach(cut); d.z.forEach(cut); d.t.forEach(cut); map = d; mapState = '';
    } catch (e) { mapState = 'failed'; }
    ctx.render();
  }
  const pics = new Map(); // cc → {w, h, img, small: canvas}
  function pic(cc) {
    let p = pics.get(cc); if (p) return p.small ? p : null;
    if (!ctx.art()) return null;
    p = {}; pics.set(cc, p);
    const raw = ctx.svg(cc), vb = (raw.match(/viewBox="([^"]+)"/) || [, '0 0 640 480'])[1].split(/[\s,]+/).map(Number), w = 640, h = Math.round(640 * vb[3] / vb[2]);
    const img = new Image();
    img.onload = () => {
      const s = document.createElement('canvas'); s.width = 256; s.height = Math.round(256 * h / w);
      const g = s.getContext('2d'); g.fillStyle = cc === 'np' ? '#dc143c' : '#fbf6ea'; g.fillRect(0, 0, s.width, s.height); g.drawImage(img, 0, 0, s.width, s.height);
      Object.assign(p, {w, h, img, small: s}); redraw();
    };
    // Firefox only draws an SVG that says how big it is
    img.src = 'data:image/svg+xml,' + encodeURIComponent(raw.replace(/<svg([^>]*)>/, (m, a) => `<svg${a.replace(/\s(width|height)="[^"]*"/g, '')} width="${w}" height="${h}">`));
    return null;
  }
  // Where a flag goes over a shape: it may stretch a little, and whatever still sticks out is trimmed.
  function lay(p, [a, b, c, d]) {
    const W = Math.max(c - a, 1), H = Math.max(d - b, 1), r = p.w / p.h, q = Math.min(r * 1.7, Math.max(r / 1.7, W / H));
    let w = W, h = w / q; if (h < H) { h = H; w = h * q; }
    return [a + (W - w) / 2, b + (H - h) / 2, w, h];
  }
  let hatch = null;
  function stripes(g) {
    if (!hatch) { const s = document.createElement('canvas'); s.width = s.height = 8; const x = s.getContext('2d'); x.fillStyle = '#1b2648'; x.fillRect(0, 0, 8, 8); x.strokeStyle = '#8b97bd'; x.lineWidth = 2; x.beginPath(); for (const o of [-8, 0, 8]) { x.moveTo(o - 1, 9); x.lineTo(o + 9, -1); } x.stroke(); hatch = s; }
    return g.createPattern(hatch, 'repeat');
  }

  /* ---------- drawing ---------- */
  // v: {cv, W, H, x, y, k}: size on screen, the map point in the middle, and pixels per map unit
  function draw(v) {
    if (!map || !v.W) return;
    const dpr = Math.min(3, devicePixelRatio || 1), g = v.cv.getContext('2d'), {k} = v, ox = v.W / 2 - v.x * k, oy = v.H / 2 - v.y * k;
    if (v.cv.width !== Math.round(v.W * dpr) || v.cv.height !== Math.round(v.H * dpr)) { v.cv.width = Math.round(v.W * dpr); v.cv.height = Math.round(v.H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = C.sea; g.fillRect(0, 0, v.W, v.H);
    const seen = ([a, b, c, d]) => c * k + ox > -4 && a * k + ox < v.W + 4 && d * k + oy > -4 && b * k + oy < v.H + 4;
    const world = () => g.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy), screen = () => g.setTransform(dpr, 0, 0, dpr, 0, 0);
    world(); g.lineJoin = 'round';
    const plain = (o, col) => { for (const s of o.g) if (seen(s.b)) { g.fillStyle = col; g.fill(s.p); g.strokeStyle = C.edge; g.lineWidth = .8 / k; g.stroke(s.p); } };
    map.t.forEach(o => plain(o, C.other));
    for (const cc in map.c) if (!lit(cc) || !pic(cc)) plain(map.c[cc], C.land);
    for (const cc in map.c) if (lit(cc)) { const p = pic(cc); if (p) for (const s of map.c[cc].g) if (seen(s.b)) paint(g, p, s, v, dpr, cc); }
    // disputed places: stripes, nobody's flag
    for (const o of map.z) for (const s of o.g) if (seen(s.b)) { const f = stripes(g); f.setTransform(new DOMMatrix([1 / (k * 1.6), 0, 0, 1 / (k * 1.6), 0, 0])); g.fillStyle = f; g.fill(s.p); g.strokeStyle = C.edge; g.lineWidth = .8 / k; g.stroke(s.p); }
    for (const cc in map.c) if (met(cc)) { g.setLineDash([4 / k, 3 / k]); line(g, map.c[cc], 1.5 / k, seen); g.setLineDash([]); }
    const o = v.pick && picked(); if (o) line(g, o, 2.2 / k, seen);
    // places too small to see at this distance become little round flags
    screen();
    const dots = LIST.filter(f => map.c[f.cc].s * k < 7).map(f => ({cc: f.cc, x: map.c[f.cc].p[0] * k + ox, y: map.c[f.cc].p[1] * k + oy, on: lit(f.cc)})).filter(d => d.x > -9 && d.x < v.W + 9 && d.y > -9 && d.y < v.H + 9);
    for (const d of dots.sort((a, b) => a.on - b.on)) {
      const me = v.pick && sel && sel.cc === d.cc, p = d.on && pic(d.cc), r = p ? dot(v) : met(d.cc) || me ? 3 : 1.7;
      g.beginPath(); g.arc(d.x, d.y, r, 0, 7);
      if (p) { const m = Math.max(2 * r / p.small.width, 2 * r / p.small.height), f = g.createPattern(p.small, 'no-repeat'); f.setTransform(new DOMMatrix([m, 0, 0, m, d.x - p.small.width * m / 2, d.y - p.small.height * m / 2])); g.fillStyle = f; } else g.fillStyle = met(d.cc) ? C.sea : '#5a6a9c';
      g.fill(); if (p || me || met(d.cc)) { g.strokeStyle = me || met(d.cc) ? C.gold : C.sea; g.lineWidth = me ? 2.2 : 1; g.stroke(); }
    }
    if (v.pulse) { const t = v.pulse.t, c = map.c[v.pulse.cc], r = 12 + t * 46; g.beginPath(); g.arc(c.p[0] * k + ox, c.p[1] * k + oy, r, 0, 7); g.strokeStyle = `rgba(255,226,122,${(1 - t) * .8})`; g.lineWidth = 2; g.stroke(); }
  }
  const dot = v => clamp(4.6 + 1.5 * Math.log2(v.k / v.rest), 3.4, 9);
  function paint(g, p, s, v, dpr, cc) {
    const [x, y, w, h] = lay(p, s.b), half = v.wipe && v.wipe.cc === cc;
    if (half) { g.fillStyle = C.land; g.fill(s.p); }
    if (w * v.k * dpr > 420 || half) { // up close, draw the real thing instead of the small copy
      g.save(); g.clip(s.p); if (half) { g.beginPath(); g.rect(s.b[0], s.b[1], (s.b[2] - s.b[0]) * v.wipe.t, s.b[3] - s.b[1]); g.clip(); }
      g.fillStyle = cc === 'np' ? '#dc143c' : '#fbf6ea'; g.fillRect(x, y, w, h); g.drawImage(p.img, x, y, w, h); g.restore();
    } else { const f = g.createPattern(p.small, 'repeat'); f.setTransform(new DOMMatrix([w / p.small.width, 0, 0, h / p.small.height, x, y])); g.fillStyle = f; g.fill(s.p); }
    g.strokeStyle = C.edge; g.lineWidth = .8 / v.k; g.stroke(s.p);
  }
  function line(g, o, w, seen) { g.strokeStyle = C.gold; g.lineWidth = w; for (const s of o.g) if (seen(s.b)) g.stroke(s.p); }
  const picked = () => !sel || !map ? null : sel.cc ? map.c[sel.cc] : sel.z != null ? map.z[sel.z] : map.t[sel.t];

  const minis = new Set();
  let asked = 0;
  function redraw() { if (asked) return; asked = requestAnimationFrame(() => { asked = 0; if (big) draw(big); minis.forEach(v => v.cv.isConnected ? draw(v) : minis.delete(v)); }); }

  /* ---------- moving around the big map ---------- */
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  function hold(v) { // keep the world on screen
    v.k = clamp(v.k, v.min, v.max);
    const hw = v.W / 2 / v.k, hh = v.H / 2 / v.k;
    v.x = hw * 2 >= map.w ? map.w / 2 : clamp(v.x, hw, map.w - hw); v.y = hh * 2 >= map.h ? map.h / 2 : clamp(v.y, hh, map.h - hh);
    // zoomed out, an up-and-down swipe on the map still scrolls the page
    if (v === big) v.cv.style.touchAction = v.k > v.rest * 1.05 ? 'none' : 'pan-y';
  }
  function zoom(v, k, sx = v.W / 2, sy = v.H / 2) { // toward the point under the finger
    const wx = v.x + (sx - v.W / 2) / v.k, wy = v.y + (sy - v.H / 2) / v.k;
    v.k = clamp(k, v.min, v.max); v.x = wx - (sx - v.W / 2) / v.k; v.y = wy - (sy - v.H / 2) / v.k; hold(v);
  }
  function fly(v, to, ms = 650) {
    cancelAnimationFrame(v.go); const from = {x: v.x, y: v.y, k: v.k};
    if (still.matches || !ms) { Object.assign(v, to); hold(v); draw(v); return; }
    const t0 = performance.now(), step = t => { const p = clamp((t - t0) / ms, 0, 1), e = 1 - Math.pow(1 - p, 3);
      v.k = from.k * Math.pow(to.k / from.k, e); v.x = from.x + (to.x - from.x) * e; v.y = from.y + (to.y - from.y) * e; hold(v); draw(v); if (p < 1) v.go = requestAnimationFrame(step); };
    v.go = requestAnimationFrame(step);
  }
  function aim(v, o, part = .34) { // a view with the place in the middle and its neighbors around it
    const [a, b, c, d] = o.g[0].b, k = clamp(Math.min(v.W * part / Math.max(c - a, 1), v.H * part * 1.3 / Math.max(d - b, 1)), v.rest, v.near);
    return o.s < 60 ? {x: o.p[0], y: o.p[1], k: v.near} : {x: (a + c) / 2, y: (b + d) / 2, k};
  }
  function hit(v, sx, sy) {
    const x = v.x + (sx - v.W / 2) / v.k, y = v.y + (sy - v.H / 2) / v.k, g = v.cv.getContext('2d');
    const near = o => Math.hypot(o.p[0] - x, o.p[1] - y) * v.k, tiny = LIST.filter(f => map.c[f.cc].s * v.k < 7).map(f => ({pick: {cc: f.cc}, d: near(map.c[f.cc])})).sort((a, b) => a.d - b.d);
    if (tiny[0] && tiny[0].d < (lit(tiny[0].pick.cc) ? dot(v) + 2 : 4)) return tiny[0].pick; // right on a little round one
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    const on = o => o.g.some(s => x >= s.b[0] && x <= s.b[2] && y >= s.b[1] && y <= s.b[3] && g.isPointInPath(s.p, x, y));
    const z = map.z.findIndex(on), cc = z < 0 && Object.keys(map.c).find(c => on(map.c[c]));
    if (z < 0 && !cc) map.t.forEach((o, t) => tiny.push({pick: {t}, d: on(o) ? 0 : near(o)})); // open sea: whatever is closest to the finger
    g.restore(); if (z >= 0) return {z}; if (cc) return {cc};
    const best = tiny.sort((a, b) => a.d - b.d)[0]; return best && best.d < 22 ? best.pick : null;
  }
  function board() { // makes the big map once
    if (big) return big;
    const cv = document.createElement('canvas'); cv.className = 'pp-canvas'; cv.setAttribute('role', 'img');
    const v = big = {cv, W: 0, H: 0, x: 0, y: 0, k: 0, pick: true}, pts = new Map(); let moved = 0, last = 0, pinch = 0;
    const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { cancelAnimationFrame(v.go); pts.set(e.pointerId, at(e)); cv.setPointerCapture(e.pointerId); if (pts.size === 1) moved = 0; pinch = 0; });
    cv.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return; const q = at(e);
      if (pts.size === 1) { moved += Math.hypot(q[0] - p[0], q[1] - p[1]); if (moved > 5) { v.x -= (q[0] - p[0]) / v.k; v.y -= (q[1] - p[1]) / v.k; hold(v); } }
      pts.set(e.pointerId, q);
      if (pts.size === 2) { moved = 99; const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (pinch) { v.x -= (m[0] - pinch.m[0]) / v.k; v.y -= (m[1] - pinch.m[1]) / v.k; zoom(v, v.k * d / pinch.d, m[0], m[1]); } pinch = {d, m}; }
      redraw();
    });
    const up = e => { const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); pinch = 0; if (e.type !== 'pointerup' || moved > 5 || pts.size) return;
      if (e.timeStamp - last < 300) { last = 0; const to = {k: clamp(v.k * 2.2, v.min, v.max)}; to.x = v.x + (p[0] - v.W / 2) * (1 / v.k - 1 / to.k); to.y = v.y + (p[1] - v.H / 2) * (1 / v.k - 1 / to.k); fly(v, to, 300); return; }
      last = e.timeStamp; const h = hit(v, ...p); if (h) choose(h, true); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const p = at(e); zoom(v, v.k * Math.exp(-e.deltaY * .01), ...p); redraw(); }, {passive: false});
    new ResizeObserver(() => size(v)).observe(cv);
    return v;
  }
  function size(v) {
    const W = v.cv.clientWidth, H = v.cv.clientHeight; if (!W || !H || !map) return;
    const first = !v.W; if (!first && W === v.W && H === v.H) { draw(v); return; }
    v.W = W; v.H = H; v.min = Math.min(W / map.w, H / map.h) * .98; v.rest = Math.max(W / map.w, H / map.h); v.near = v.rest * 7; v.max = v.rest * 16;
    if (first) { const o = picked(); Object.assign(v, o ? {...aim(v, o), k: v.rest * 1.02} : {x: 4150, y: map.h / 2, k: v.rest}); }
    hold(v); draw(v);
  }

  /* ---------- screens ---------- */
  const E = s => ctx.esc(s), link = s => /^https?:/.test(s) ? s : 'https://en.wikipedia.org/wiki/' + encodeURIComponent(s.replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%3A/g, ':');
  const src = (s, what) => `<a href="${E(link(s))}" target="_blank" rel="noopener">${what}</a>`;
  const top = f => `<div class="pp-top"><span class="pp-flag">${ctx.img(f.cc, 'Flag of ' + f.name)}</span><div><h1>${E(f.name)}</h1><p>${E(f.cap)} · ${E(f.area)}</p></div></div>`;
  function page(cc) { // one country's page
    const f = BY.get(cc), [fact, word, who] = PAGES[cc];
    return `${top(f)}
    <p class="pp-fact">${E(fact[0])}</p>
    <div class="pp-word"><p><dfn>${E(word[0])}</dfn> <i>${E(word[1])}</i></p><p>${E(word[2])}</p></div>
    <div class="pp-who"><p><b>${E(who[0])}</b> <i>${E(who[1])}</i></p><p>${E(who[2])}</p></div>
    <p class="pp-src">Read more: ${src(fact[1], 'the fact')}, ${src(word[3], 'the word')}, ${src(who[3], 'the thinker')}</p>`;
  }
  function caption() {
    if (sel && sel.cc && lit(sel.cc)) return page(sel.cc);
    if (sel && sel.z != null && map) { const z = map.z[sel.z]; return `<h1>${E(z.n)}</h1><p class="pp-note">${E(z.x)} It stays striped here, with nobody's flag on it.</p>`; }
    if (sel && sel.t != null && map) { const t = map.t[sel.t], o = BY.get(t.o); return `<h1>${E(t.n)}</h1><p class="pp-note">It isn't one of the 197 countries in this book. It's tied to ${/^(United|Netherlands)/.test(o.name) ? 'the ' : ''}${E(o.name)}.${t.x ? ' ' + E(t.x) : ''}</p>`; }
    if (sel && sel.cc) {
      const f = BY.get(sel.cc), n = away(sel.cc);
      return `<h1>${E(f.name)}</h1><p class="pp-note">${met(sel.cc) ? 'You met this flag today. Name it tomorrow and it lights up.' : n === 1 ? 'Still dark. Its flag is the next new one.' : n ? `Still dark. Its flag is ${n} new flags away.` : 'Still dark. Name its flag and it lights up.'}</p>`;
    }
    return `<h1>Nothing lit yet</h1><p class="pp-note">You meet a flag on today's page, and the next day you name it. That's when its country lights up here.</p>`;
  }
  function album() {
    const got = LIST.filter(f => lit(f.cc) || met(f.cc)), n = known().length;
    const groups = AREAS.map(a => ({a, all: LIST.filter(x => x.area === a).length, mine: got.filter(x => x.area === a)})).filter(g => g.mine.length);
    return `${got.length > 2 ? '<button class="btn plain wide" data-flag="drill">Practice the ones you have</button>' : ''}
    ${groups.map(g => `<h2>${E(g.a)} <span class="muted small">${g.mine.filter(x => lit(x.cc)).length} of ${g.all}</span></h2><div class="fl-grid">${g.mine.map(x => `<button data-pp="show" data-cc="${x.cc}">${ctx.img(x.cc, '')}<span>${E(x.name)}</span></button>`).join('')}</div>`).join('')}
    <p class="pp-src">${n < LIST.length ? 'Striped places are ones that countries disagree about. ' : ''}Map shapes from ${src('https://www.naturalearthdata.com/', 'Natural Earth')}.</p>`;
  }
  function todo() { // today's flags still waiting on the daily page
    const p = ctx.plan(), n = p.first.length + p.old.length;
    return n ? `<button class="pp-todo" data-go="daily">${p.first.length ? 'A country is waiting for you to name its flag' : n === 1 ? 'One of your flags came back to be named' : n + ' of your flags came back to be named'}</button>` : p.next ? '<button class="pp-todo" data-go="daily">Today\'s new flag is waiting</button>' : '';
  }
  function view(m) { // m: the whole main area
    if (!sel || sel.auto) { const f = newest(); sel = f ? {cc: f.cc, auto: true} : null; }
    const n = known().length;
    m.innerHTML = `<div class="pp-map"><div class="pp-hold"></div><p class="pp-count"><b>${n}</b> of ${LIST.length} lit</p>
      <div class="pp-zoom"><button data-pp="in" aria-label="Zoom in">+</button><button data-pp="out" aria-label="Zoom out">−</button></div></div>
    <section class="page pp">${todo()}<article id="ppPage" aria-live="polite">${caption()}</article>${album()}</section>`;
    const hold = m.querySelector('.pp-hold');
    if (!map) { hold.innerHTML = mapState === 'failed' ? '<p>The map hasn\'t downloaded to this device yet. Connect to the internet once and it\'ll work offline after that. <button class="link" data-pp="retry">Try again</button></p>' : '<p>Unfolding the map…</p>'; if (!mapState) load(); return; }
    const v = board(); v.cv.setAttribute('aria-label', `World map with ${n} of ${LIST.length} countries lit. Every lit country is also listed below.`);
    hold.append(v.cv); size(v);
  }
  function choose(s, tap) {
    sel = s; const p = document.getElementById('ppPage'); if (p) p.innerHTML = caption();
    if (!big || !map) return;
    const o = picked(); if (tap) draw(big); else fly(big, aim(big, o));
  }
  // the moment a country lights up, on today's page after you name its flag
  const moment = cc => `${top(BY.get(cc))}<div class="pp-mini"></div><p class="fl-hook">${E(PAGES[cc][0][0])}</p>`;
  function mini(box, cc, again) {
    if (!map) { if (!mapState) load(); return; }
    const cv = document.createElement('canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', BY.get(cc).name + ' lit up on the map'); box.append(cv);
    const v = {cv, W: cv.clientWidth, H: cv.clientHeight}; if (!v.W) return;
    v.min = v.W / map.w; v.rest = Math.max(v.W / map.w, v.H / map.h); v.near = v.max = .5;
    const o = map.c[cc]; Object.assign(v, aim(v, o, .45)); hold(v); minis.add(v);
    if (still.matches || again) { draw(v); return; }
    v.wipe = {cc, t: 0}; const t0 = performance.now() + 350;
    const step = t => { if (!cv.isConnected) return; const p = clamp((t - t0) / 900, 0, 1); v.wipe = p < 1 ? {cc, t: 1 - Math.pow(1 - p, 3)} : null; v.pulse = p > .25 && p < 1 ? {cc, t: (p - .25) / .75} : null; draw(v); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-pp]'); if (!b || !ctx) return;
    switch (b.dataset.pp) {
      case 'show': choose({cc: b.dataset.cc}); scrollTo({top: 0, behavior: still.matches ? 'auto' : 'smooth'}); break;
      case 'in': case 'out': if (big && map) fly(big, {x: big.x, y: big.y, k: clamp(big.k * (b.dataset.pp === 'in' ? 2 : .5), big.min, big.max)}, 260); break;
      case 'retry': mapState = ''; ctx.render(); break;
    }
  });
  const enter = () => { sel = null; if (big) big.W = 0; };
  return {init: c => { ctx = c; }, view, mini, page, lit, enter, preload: load, moment, count: () => known().length};
})();
