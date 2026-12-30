// Constellation: every card you've learned is a star over the book on Home, and related ones are joined up.
// A star never moves, so where it sits becomes one more way to remember it. Places are in sky-map.js, made by tools/build-sky.js.
// It saves nothing to the account. A card is lit once it's been remembered in review, or kept from a daily idea, a dinner or the rabbit hole.
// Forgetting a card makes its star small again but never puts it out.
// This device remembers which stars it has already shown (localStorage pb-sky), so new ones can fly up out of the book.
window.PBSky = (() => {
  const AT = window.PB_SKY_AT || {}, W = 1000, BOTTOM = 1298, BOOK = [514, 1180]; // the sky's size, and where the open pages are
  const H = window.PBHole;
  const GROUPS = (window.PB_SKY_GROUPS || []).map(([name, ids]) => ({name, ids: ids.split(' ')}))
    .concat((window.PB_GUESTS || []).map(g => ({name: window.PB_SKY_GUESTS[g.id], guest: g.short, ids: g.nights.map((_, n) => `g-${g.id}-${n}`)})));
  const HOME = new Map(); GROUPS.forEach(g => g.ids.forEach(id => HOME.set(id, g)));
  const MORE = new Map(); (window.PB_SKY_LINKS || []).forEach(([a, b, note]) => [[a, b], [b, a]].forEach(([x, y]) => { if (!MORE.has(x)) MORE.set(x, []); MORE.get(x).push({key: y, note}); }));
  const still = matchMedia('(prefers-reduced-motion: reduce)'), clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  let ctx = null;
  let big = null;   // the full sky: it outlives redraws, so a sync doesn't throw you back to the start
  let sel = null;   // {key} a star, {g} a constellation, or null for the whole sky
  let fresh = [];   // stars that went up since this device last looked
  let sky = null;   // {stars: Map(key → star), lines} as last worked out

  /* ---------- what's up there ---------- */
  const learned = c => c.reps > 0 || c.lapses > 0 || /^[dhg]-/.test(c.id);
  const size = c => !learned(c) ? 0 : c.ivl >= 30 ? 3 : c.ivl >= 7 ? 2 : 1;
  const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 17);
  let own = {sig: '', at: new Map()};
  function places(list) { // cards that were typed in by hand: next to whatever they're linked to, or in the emptiest spot
    const sig = list.map(s => s.key + ':' + (s.c.links || []).map(l => l.id)).join('|'); if (sig === own.sig) return own.at;
    const at = new Map(), taken = Object.values(AT).slice();
    list.forEach(s => {
      const by = (s.c.links || []).map(l => AT[l.id] || at.get(l.id)).find(Boolean); let best = null;
      for (let i = 0; i < 40; i++) {
        const r = hash(s.key + '~' + i), a = (r % 628) / 100, d = 34 + (r >>> 10) % 60;
        const p = by ? [by[0] + Math.cos(a) * d, by[1] + Math.sin(a) * d] : [30 + r % 940, 60 + (r >>> 9) % 1020];
        if (p[0] < 16 || p[0] > W - 16 || p[1] < 26 || p[1] > 1120) continue;
        const room = Math.min(...taken.map(t => Math.hypot(t[0] - p[0], t[1] - p[1]))); if (!best || room > best.room) best = {room, p};
        if (by ? room > 26 : room > 60) break;
      }
      const p = best ? best.p : [W / 2, 600]; at.set(s.key, p); taken.push(p);
    });
    own = {sig, at}; return at;
  }
  function chart() {
    const stars = new Map();
    ctx.cards.forEach(c => { const key = H.keyOf(c); if (!stars.has(key)) stars.set(key, {key, c, size: size(c), at: AT[key]}); });
    const loose = [...stars.values()].filter(s => !s.at).sort((a, b) => (a.c.created || 0) - (b.c.created || 0) || (a.key < b.key ? -1 : 1)), at = places(loose);
    loose.forEach(s => { s.at = at.get(s.key); });
    const lines = [], done = new Set(), lit = [...stars.values()].filter(s => s.size);
    const ends = []; // lines that wait for a card you haven't learned yet
    lit.forEach(s => links(s.key, stars).forEach(l => { const o = stars.get(l.key), id = [s.key, l.key].sort().join(); if (!o || done.has(id)) return; done.add(id);
      if (!o.size) { if (HOME.get(s.key) && HOME.get(s.key) === HOME.get(l.key)) ends.push({a: s, b: o}); return; }
      const g = HOME.get(s.key), h = HOME.get(l.key); lines.push({a: s, b: o, near: g && h ? g === h : Math.hypot(s.at[0] - o.at[0], s.at[1] - o.at[1]) < 150}); }));
    return sky = {stars, lines, ends, lit};
  }
  function links(key, stars) { // why this star connects to others: the rabbit hole's reasons, the ones written for the sky, your own, and dinners in order
    const out = H.near(key).concat((MORE.get(key) || [])), g = HOME.get(key);
    if (g && g.guest) { const up = g.ids.filter(id => stars.has(id)), i = up.indexOf(key); [up[i - 1], up[i + 1]].forEach(k => { if (k) out.push({key: k, note: `Both from dinner with ${g.guest}.`}); }); }
    const seen = new Set([key]); return out.filter(l => !seen.has(l.key) && seen.add(l.key));
  }
  const litIn = g => g.ids.map(id => sky.stars.get(id)).filter(s => s && s.size);
  const found = () => GROUPS.map(g => ({g, lit: litIn(g)})).filter(x => x.lit.length > 2).sort((a, b) => b.lit.length - a.lit.length);
  const count = () => { let n = 0; ctx.cards.forEach(c => { if (learned(c)) n++; }); return n; };
  const plural = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
  const title = s => s.c.deck === 'quotes' || /^[dhg]-/.test(s.key) ? s.c.front : ctx.shortTitle(s.c);

  /* ---------- drawing, in the style of the picture on Home: wide thin flares, warm in the middle ---------- */
  function flare(g, x, y, r, a = 1) {
    const L = r * 3.1, V = r * 1.55, t = Math.max(.55, r * .13);
    g.globalAlpha = a; g.fillStyle = '#e9a24a'; g.beginPath(); g.ellipse(x, y, r * .62, r * .5, 0, 0, 7); g.fill();
    g.fillStyle = '#ffe6ab'; g.beginPath(); g.moveTo(x - L, y); g.lineTo(x, y - t); g.lineTo(x + L, y); g.lineTo(x, y + t); g.closePath(); g.moveTo(x, y - V); g.lineTo(x + t, y); g.lineTo(x, y + V); g.lineTo(x - t, y); g.closePath(); g.fill();
    g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(x, y, r * .3, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  let back = null, art = null; // the light coming out of the book, painted once
  function backdrop() {
    if (back) return back;
    if (!art) { art = new Image(); art.onload = redraw; art.src = 'home.jpg'; }
    if (!art.complete || !art.naturalWidth) return null;
    const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = BOTTOM; return [c, c.getContext('2d')]; };
    const [cv, g] = make(), [pic, p] = make(), k = W / 1440;
    g.fillStyle = '#0b1024'; g.fillRect(0, 0, W, BOTTOM);
    const d = g.getImageData(0, 0, W, BOTTOM), a = d.data, soft = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
    for (let y = 0, i = 0; y < BOTTOM; y++) { // a beam that widens as it leaves the pages, with airbrush grain
      const half = 210 + Math.max(0, 1160 - y) * .5, tall = (.42 + .58 * soft(y / 1050)) * soft((1290 - y) / 190) * soft((y + 40) / 260);
      for (let x = 0; x < W; x++, i += 4) { const l = Math.pow(soft(1 - Math.abs(x - BOOK[0]) / half), .8) * tall * soft(Math.min(x, W - x) / 170), n = (Math.random() - .5) * (4 + 13 * l); a[i] = 11 + 24 * l + n; a[i + 1] = 16 + 70 * l + n; a[i + 2] = 36 + 122 * l + n; }
    }
    g.putImageData(d, 0, 0);
    p.drawImage(art, 0, 330, 1440, 415, 0, 1010, W, 415 * k);
    p.globalCompositeOperation = 'destination-in';
    let m = p.createLinearGradient(0, 1010, 0, 1160); m.addColorStop(0, 'transparent'); m.addColorStop(1, '#000'); p.fillStyle = m; p.fillRect(0, 0, W, BOTTOM);
    m = p.createLinearGradient(0, 0, W, 0); [[0, 'transparent'], [.22, '#000'], [.78, '#000'], [1, 'transparent']].forEach(([o, c]) => m.addColorStop(o, c)); p.fillStyle = m; p.fillRect(0, 0, W, BOTTOM);
    g.drawImage(pic, 0, 0);
    return back = cv;
  }
  const spot = (v, s) => { // where a star is right now: on its way up from the book, or home
    const r = v.rise && v.rise.at.get(s.key); if (r == null) return [s.at[0], s.at[1], 1];
    const t = clamp((v.rise.t - r) / 1000, 0, 1), e = 1 - Math.pow(1 - t, 3); return [BOOK[0] + (s.at[0] - BOOK[0]) * e * (1.4 - .4 * e), BOOK[1] + (s.at[1] - BOOK[1]) * e, t];
  };
  function draw(v) {
    if (!v.W || !sky) return;
    const dpr = Math.min(3, devicePixelRatio || 1), g = v.cv.getContext('2d'), {k} = v, ox = v.W / 2 - v.x * k, oy = v.H / 2 - v.y * k;
    if (v.cv.width !== Math.round(v.W * dpr) || v.cv.height !== Math.round(v.H * dpr)) { v.cv.width = Math.round(v.W * dpr); v.cv.height = Math.round(v.H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0b1024'; g.fillRect(0, 0, v.W, v.H);
    const b = backdrop(); if (b) g.drawImage(b, ox, oy, W * k, BOTTOM * k);
    const zoomed = Math.sqrt(k / v.rest), me = sel && sel.key && sky.stars.get(sel.key), group = sel && sel.g;
    const mates = me ? new Set(links(me.key, sky.stars).map(l => l.key)) : null, on = s => !sel || (me ? s === me || mates.has(s.key) : group.ids.includes(s.key));
    const xy = s => { const p = spot(v, s); return [p[0] * k + ox, p[1] * k + oy, p[2]]; };
    sky.stars.forEach(s => { if (s.size) return; const [x, y] = xy(s); g.globalAlpha = on(s) ? .8 : .4; g.fillStyle = '#9db4e2'; g.beginPath(); g.arc(x, y, clamp(1.25 * zoomed, 1.2, 3), 0, 7); g.fill(); }); g.globalAlpha = 1;
    if (!v.rise) { g.setLineDash([2, 4]); g.lineWidth = 1; sky.ends.forEach(l => { const [x, y] = xy(l.a), [p, q] = xy(l.b), hot = me ? l.a === me || l.b === me : group && on(l.a); g.strokeStyle = `rgba(157,180,226,${hot ? .9 : sel ? .15 : .42})`; g.beginPath(); g.moveTo(x, y); g.lineTo(p, q); g.stroke(); }); g.setLineDash([]); }
    sky.lines.forEach(l => {
      const [x, y, t] = xy(l.a), [p, q, u] = xy(l.b); if (t < 1 || u < 1) return;
      const hot = me ? l.a === me || l.b === me : group && l.near && on(l.a) && on(l.b), d = Math.hypot(p - x, q - y) || 1, gap = Math.min(d * .22, 5 * zoomed), dx = (p - x) / d * gap, dy = (q - y) / d * gap;
      if (!l.near && !hot && (sel || k < v.rest * .5)) return;
      g.strokeStyle = hot ? '#ffe27a' : l.near ? 'rgba(255,230,171,.62)' : 'rgba(157,180,226,.17)'; if (sel && !hot) g.strokeStyle = 'rgba(255,230,171,.2)'; g.lineWidth = hot ? 1.8 : l.near ? 1.1 : .8;
      g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(p - dx, q - dy); g.stroke();
    });
    const r = s => [0, 2.7, 4, 5.8][s.size] * clamp(zoomed, .8, 2.2);
    sky.lit.forEach(s => { const [x, y, t] = xy(s); if (t <= 0) return; flare(g, x, y, r(s) * (t < 1 ? 1.5 : 1), on(s) ? 1 : .45); });
    if (me) { const [x, y] = xy(me); g.strokeStyle = '#ffe27a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r(me) * 1.4 + 9, 0, 7); g.stroke(); }
    if (v.rise) return;
    // words, most important first; one that would land on another waits until you're closer
    const boxes = [[0, 0, 130, 56]], word = (text, x, y, font, color, must) => {
      if (x < 0 || x > v.W) return; g.font = font; const w = g.measureText(text).width, h = 20; x = clamp(x, w / 2 + 8, v.W - w / 2 - 8);
      if (y < 14 || y > v.H - 8) return; const box = [x - w / 2 - 4, y - h / 2, x + w / 2 + 4, y + h / 2]; if (!must && boxes.some(o => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) return; boxes.push(box);
      g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = 'rgba(11,18,42,.8)'; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
    };
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const short = s => { const t = title(s); return t.length > 26 ? t.slice(0, 24).replace(/\s+\S*$/, '') + '…' : t; }, name = '700 13px Figtree, sans-serif';
    const under = (s, color, must) => { // on whichever side has fewer lines
      const [x, y] = xy(s); let way = 0; sky.lines.forEach(l => { const o = l.a === s ? l.b : l.b === s ? l.a : null; if (o && (me ? o === me || s === me : l.near)) way += Math.sign(o.at[1] - s.at[1]); });
      word(short(s), x, y + (r(s) + (s === me ? 22 : 15)) * (way > 0 ? -1 : 1), name, color, must); };
    if (me) { under(me, '#ffe27a', true); mates.forEach(m => { const s = sky.stars.get(m); if (s) under(s, s.size ? '#fbf6ea' : '#b9c8ea'); }); return; }
    if (group) { sky.lit.filter(on).forEach(s => under(s, '#fbf6ea')); return; }
    found().forEach(({g: c, lit}) => { const p = lit.map(xy), x = p.reduce((a, q) => a + q[0], 0) / p.length, y = Math.max(...p.map(q => q[1])) + 17; word(c.name, x, y, `400 ${Math.round(clamp(15 * zoomed, 15, 24))}px Gloock, serif`, '#ffe9b0'); });
    if (k > v.rest * 2.1) [...sky.lit].sort((a, b) => b.size - a.size).forEach(s => under(s, 'rgba(251,246,234,.92)'));
  }
  let asked = 0;
  function redraw() { if (asked) return; asked = requestAnimationFrame(() => { asked = 0; if (big && big.cv.isConnected) draw(big); }); }

  /* ---------- moving around ---------- */
  function hold(v) {
    v.k = clamp(v.k, v.min, v.max); const hw = v.W / 2 / v.k, hh = v.H / 2 / v.k;
    v.x = hw * 2 >= W ? W / 2 : clamp(v.x, hw, W - hw); v.y = hh * 2 >= BOTTOM ? BOTTOM - hh : clamp(v.y, hh, BOTTOM - hh); // the book stays on the ground
    v.cv.style.touchAction = v.k > v.rest * 1.05 ? 'none' : 'pan-y'; // zoomed out, an up-and-down swipe still scrolls the page
  }
  function zoom(v, k, sx, sy) { const wx = v.x + (sx - v.W / 2) / v.k, wy = v.y + (sy - v.H / 2) / v.k; v.k = clamp(k, v.min, v.max); v.x = wx - (sx - v.W / 2) / v.k; v.y = wy - (sy - v.H / 2) / v.k; hold(v); }
  function fly(v, to, ms = 650) {
    cancelAnimationFrame(v.go); if (still.matches) { Object.assign(v, to); hold(v); draw(v); return; }
    const from = {x: v.x, y: v.y, k: v.k}, t0 = performance.now(), step = t => { const p = clamp((t - t0) / ms, 0, 1), e = 1 - Math.pow(1 - p, 3); v.k = from.k * Math.pow(to.k / from.k, e); v.x = from.x + (to.x - from.x) * e; v.y = from.y + (to.y - from.y) * e; hold(v); draw(v); if (p < 1) v.go = requestAnimationFrame(step); };
    v.go = requestAnimationFrame(step);
  }
  function frame(v, stars, most) { // a view that fits these stars, with room for their names
    const xs = stars.map(s => s.at[0]), ys = stars.map(s => s.at[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
    return {x: (a + b) / 2, y: (c + d) / 2 + 8 / v.k, k: clamp(Math.min((v.W - 110) / Math.max(b - a, 1), (v.H - 120) / Math.max(d - c, 1)), v.rest, v.rest * most)};
  }
  function aim(v) {
    if (sel && sel.key && sky.stars.has(sel.key)) { const s = sky.stars.get(sel.key); return frame(v, [s, ...links(s.key, sky.stars).map(l => sky.stars.get(l.key)).filter(Boolean)], 4.5); }
    if (sel && sel.g && litIn(sel.g).length) return frame(v, litIn(sel.g), 4);
    return {x: W / 2, y: BOTTOM / 2, k: v.rest};
  }
  function hit(v, sx, sy) {
    let best = null; sky.stars.forEach(s => { const d = Math.hypot((s.at[0] - v.x) * v.k + v.W / 2 - sx, (s.at[1] - v.y) * v.k + v.H / 2 - sy) + (s.size ? 0 : 7); if (d < 26 && (!best || d < best.d)) best = {d, s}; });
    return best && best.s;
  }
  function board() { // makes the big sky once
    if (big) return big;
    const cv = document.createElement('canvas'); cv.className = 'pp-canvas'; cv.setAttribute('role', 'img');
    const v = big = {cv, W: 0, H: 0, x: 0, y: 0, k: 0}, pts = new Map(); let moved = 0, last = 0, pinch = 0;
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
      const s = hit(v, ...p); if (s) { last = 0; choose({key: s.key}); return; }
      if (e.timeStamp - last < 300) { last = 0; const k = clamp(v.k * 2, v.min, v.max); fly(v, {k, x: v.x + (p[0] - v.W / 2) * (1 / v.k - 1 / k), y: v.y + (p[1] - v.H / 2) * (1 / v.k - 1 / k)}, 300); return; }
      last = e.timeStamp; if (sel) { sel = null; paint(); draw(v); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(v, v.k * Math.exp(-e.deltaY * .01), ...at(e)); redraw(); }, {passive: false});
    new ResizeObserver(() => fit(v)).observe(cv);
    if (document.fonts) Promise.all([document.fonts.load('16px Gloock'), document.fonts.load('700 13px Figtree')]).then(redraw, () => {});
    return v;
  }
  function fit(v) {
    const w = v.cv.clientWidth, h = v.cv.clientHeight; if (!w || !h) return;
    const first = !v.W; if (first || w !== v.W || h !== v.H) { v.W = w; v.H = h; v.min = v.rest = Math.min(w / W, h / BOTTOM); v.max = v.rest * 7; if (first) { v.k = v.rest; Object.assign(v, aim(v)); } }
    hold(v); draw(v);
  }
  function rise(v, keys) { // new stars fly up out of the book, then their lines appear
    if (still.matches || !keys.length) return;
    const gap = Math.min(170, 1500 / keys.length), t0 = performance.now() + 350, run = v.rise = {t: -1, at: new Map(keys.map((key, i) => [key, i * gap]))}, end = (keys.length - 1) * gap + 1000;
    const step = t => { if (v.rise !== run) return; run.t = t - t0; if (run.t >= end || !v.cv.isConnected) v.rise = null; else requestAnimationFrame(step); if (v.cv.isConnected) draw(v); };
    requestAnimationFrame(step);
  }

  /* ---------- the page under the sky ---------- */
  const E = s => ctx.esc(s), cut = s => s.length > 90 ? s.slice(0, 84).replace(/\s+\S*$/, '') + '…' : s;
  const row = (s, note) => `<button class="item sky-row ${s.size ? '' : 'dark'}" data-sky="star" data-key="${E(s.key)}"><span class="t">${E(cut(title(s)))}</span>${note ? `<span class="s">${E(note)}</span>` : ''}</button>`;
  const whole = '<p class="sky-all"><button class="link" data-sky="all">See the whole sky</button></p>';
  function caption() {
    const s = sel && sel.key && sky.stars.get(sel.key);
    if (s) {
      const c = s.c, up = links(s.key, sky.stars).map(l => ({...l, s: sky.stars.get(l.key)})).filter(l => l.s).sort((a, b) => !!b.s.size - !!a.s.size), t = title(s);
      const held = !s.size ? 'Not a star yet. Remember it in review and it lights up.' : s.size === 1 ? 'A new star. It grows as you keep remembering it.' : s.size === 2 ? 'You\'ve held on to this one for over a week.' : 'You\'ve held on to this one for over a month.';
      return `<h1 class="${t.length > 60 ? 'long' : ''}">${E(t)}</h1><p class="pp-note muted">${held}</p>
      <p class="sky-text">${E(c.deck === 'quotes' ? c.back.split('\n')[0] : ctx.firstSentence(c.back))}</p>
      <button class="btn" data-act="view" data-id="${E(c.id)}">See card</button>
      ${up.length ? `<h2>Connects to</h2><div class="list">${up.map(l => row(l.s, (l.note || 'You linked these.') + (l.s.size ? '' : ' (Not learned yet)'))).join('')}</div>` : '<p class="muted sky-none">Nothing in your book connects to this yet. Open the card to link it to another.</p>'}${whole}`;
    }
    if (sel && sel.g) {
      const lit = litIn(sel.g), dark = sel.g.ids.filter(id => sky.stars.has(id)).length - lit.length;
      return `<h1>${E(sel.g.name)}</h1><p class="pp-note muted">${plural(lit.length, 'star')}.${dark ? ` ${dark === 1 ? 'One more card in your book belongs' : dark + ' more cards in your book belong'} here once you learn ${dark === 1 ? 'it' : 'them'}.` : ''}</p><div class="list">${lit.map(x => row(x)).join('')}</div>${whole}`;
    }
    if (!sky.lit.length) return `<h1>No stars yet</h1><p class="pp-note">Every dot up there is a card in your book. Remember one in review and it turns into a star. Ideas you keep go up right away.</p><button class="btn" data-go="review">Review cards</button>`;
    const named = found(), inside = new Set(named.flatMap(x => x.lit.map(y => y.key))), rest = sky.lit.filter(x => !inside.has(x.key)), news = fresh.map(k => sky.stars.get(k)).filter(x => x && x.size);
    return `${news.length ? `<h2>${news.length === 1 ? 'New star' : plural(news.length, 'new star')}</h2><div class="list">${news.slice(0, 5).map(x => row(x)).join('')}</div>` : ''}
    <p class="pp-note">Every card you've learned is a star, and it grows the longer you remember it. The faint dots are cards you haven't learned yet. Tap any of them.</p>
    <h2>Constellations</h2>${named.length ? `<div class="list">${named.map(x => `<button class="item sky-row" data-sky="group" data-n="${GROUPS.indexOf(x.g)}"><span class="t">${E(x.g.name)}</span><span class="s">${plural(x.lit.length, 'star')}</span></button>`).join('')}</div>` : '<p class="muted">Learn three cards that belong together and they get a name.</p>'}
    ${rest.length ? `<details class="why"><summary>${named.length ? 'Other stars' : 'Your stars'} (${rest.length})</summary><div class="list">${rest.map(x => row(x)).join('')}</div></details>` : ''}`;
  }
  function paint() { const p = document.getElementById('skyPage'); if (p) p.innerHTML = caption(); }
  function choose(s) {
    sel = s; paint(); if (big && big.W) fly(big, aim(big));
  }
  function view(m) { // m: the whole main area
    if (!ctx.ready()) { m.innerHTML = '<p class="empty">Waiting for the stars to come out…</p>'; return; }
    chart(); if (sel && sel.key && !sky.stars.has(sel.key)) sel = null;
    const open = !!m.querySelector('.sky-map .pp-canvas'), n = sky.lit.length, more = open && !!m.querySelector('#skyPage details[open]');
    if (!open) m.innerHTML = `<div class="pp-map sky-map"><div class="pp-hold"></div><p class="pp-count"></p>
      <div class="pp-zoom"><button data-sky="in" aria-label="Zoom in">+</button><button data-sky="out" aria-label="Zoom out">−</button></div></div>
    <section class="page pp"><article id="skyPage" aria-live="polite"></article></section>`;
    m.querySelector('.pp-count').innerHTML = `<b>${n}</b> ${n === 1 ? 'star' : 'stars'}`;
    const v = board(); v.cv.setAttribute('aria-label', `Your sky, with ${plural(n, 'star')}. They're all listed below too.`);
    let old = null; try { old = JSON.parse(localStorage.getItem('pb-sky')); } catch (e) {}
    const was = new Set(old || []), news = sky.lit.filter(s => !was.has(s.key)).map(s => s.key);
    if (news.length || was.size !== n) try { localStorage.setItem('pb-sky', JSON.stringify(sky.lit.map(s => s.key))); } catch (e) {}
    if (old) fresh = [...new Set(fresh.concat(news))];
    paint(); if (more) { const d = m.querySelector('#skyPage details'); if (d) d.open = true; }
    if (!open) m.querySelector('.pp-hold').append(v.cv);
    rise(v, news); fit(v);
  }
  const enter = () => { sel = null; fresh = []; if (big) { big.W = 0; big.rise = null; } };

  /* ---------- on Home: the same stars, small, in the picture ---------- */
  const door = () => { const n = ctx.ready() ? count() : 0; return `<button class="sky-door" data-go="sky"><span class="sky-pill">${n ? `<b>${n}</b> ${n === 1 ? 'star' : 'stars'} in your sky` : 'Open your sky'}</span></button>`; };
  function home() { // over the book in the picture
    const cv = document.getElementById('homeSky'); if (!cv || !ctx.ready()) return;
    const box = cv.getBoundingClientRect(), w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(3, devicePixelRatio || 1); if (!box.width) return;
    const {lines, lit} = chart(), g = cv.getContext('2d'); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const xy = s => [s.at[0] / W * w, s.at[1] / 1130 * h], r = w > 600 ? 1.5 : 1, say = document.querySelector('.daily'), dy = box.top - document.querySelector('.home').getBoundingClientRect().top;
    const t = say && {x: say.offsetLeft + 18, w: say.offsetWidth - 36, top: say.offsetTop - dy - 8, end: say.offsetTop + say.offsetHeight - dy + 8};
    const line = (a, b) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }, px = s => [0, 2.6, 3.6, 4.8][s.size] * r; g.strokeStyle = 'rgba(255,226,150,.75)'; g.lineWidth = r;
    // the constellation you added to last, at a size you can make out, between the words and the book
    const when = s => (s.c.last || '') + String(s.c.updated || s.c.created || 0).padStart(15, '0'), newest = x => x.lit.map(when).sort().pop(), show = found().sort((a, b) => newest(a) < newest(b) ? 1 : -1)[0];
    let band = null;
    if (show && t && h - t.end > 84) {
      const xs = show.lit.map(s => s.at[0]), ys = show.lit.map(s => s.at[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys), tall = h - t.end - 34, k = Math.min(w * .6 / Math.max(b - a, 1), tall / Math.max(d - c, 1), 1.5 * r);
      const at = s => [w * .5 + (s.at[0] - (a + b) / 2) * k, t.end + 8 + tall / 2 + (s.at[1] - (c + d) / 2) * k]; band = t.end;
      g.save(); g.translate(w * .5, t.end + 10 + tall / 2); g.scale(1, Math.min(1, tall * 1.5 / (w * .6))); const dim = g.createRadialGradient(0, 0, 0, 0, 0, w * .36); dim.addColorStop(0, 'rgba(9,15,38,.72)'); dim.addColorStop(.55, 'rgba(9,15,38,.5)'); dim.addColorStop(1, 'rgba(9,15,38,0)'); g.fillStyle = dim; g.fillRect(-w, -w, 2 * w, 2 * w); g.restore(); // hushes the painted stars behind it
      g.lineWidth = 1.5 * r; g.strokeStyle = '#ffe296';
      lines.forEach(l => { if (show.lit.includes(l.a) && show.lit.includes(l.b)) line(at(l.a), at(l.b)); }); show.lit.forEach(s => flare(g, ...at(s), px(s) * 1.5)); g.lineWidth = r; g.strokeStyle = 'rgba(255,226,150,.75)';
      g.font = `400 ${Math.round(14 * r)}px Gloock, serif`; g.textAlign = 'center'; g.fillStyle = '#ffe9b0'; g.shadowColor = '#0b1024'; g.shadowBlur = 6; g.fillText(show.g.name, w * .5, t.end + 14 + tall / 2 + (d - c) * k / 2 + 14 * r); g.shadowBlur = 0;
    }
    const quiet = ([x, y]) => t && x > t.x && x < t.x + t.w && y > t.top && y < t.end; // stars behind the words stay faint, so the words are easy to read
    lines.forEach(l => { const p = xy(l.a), q = xy(l.b); if (l.near && !quiet(p) && !quiet(q) && !(band != null && Math.max(p[1], q[1]) > band)) line(p, q); });
    lit.forEach(s => { const p = xy(s); if (band == null || p[1] < band) flare(g, ...p, px(s), quiet(p) ? .3 : 1); });
  }

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-sky]'); if (!b || !ctx || !sky) return;
    const top = () => { if (scrollY > 40) scrollTo({top: 0, behavior: still.matches ? 'auto' : 'smooth'}); };
    switch (b.dataset.sky) {
      case 'star': choose({key: b.dataset.key}); top(); break;
      case 'group': choose({g: GROUPS[+b.dataset.n]}); top(); break;
      case 'all': choose(null); top(); break;
      case 'in': case 'out': if (big && big.W) fly(big, {x: big.x, y: big.y, k: clamp(big.k * (b.dataset.sky === 'in' ? 2 : .5), big.min, big.max)}, 260); break;
    }
  });
  let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(home, 150); });
  return {init: c => { ctx = c; }, view, enter, home, door, learned};
})();
