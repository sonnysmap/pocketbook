// Gives every idea a fixed place in the sky (sky-map.js), so a star is always where you last saw it.
// Run from anywhere after changing sky-data.js or hole-data.js: node tools/build-sky.js, then sh tools/mksw.sh
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
global.window = {}; ['seed', 'daily-data', 'guests-data', 'hole-data', 'sky-data'].forEach(f => require(path.join(root, f + '.js')));
const w = window, W = 1000, H = 1130; // stars go here. The book sits underneath
let s = 7; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const groups = w.PB_SKY_GROUPS.map(([name, ids]) => ({name, ids: ids.split(' ')})).concat(Object.keys(w.PB_SKY_GUESTS).map(g => ({name: w.PB_SKY_GUESTS[g], guest: true, ids: [0, 1, 2, 3, 4, 5, 6].map(n => `g-${g}-${n}`)})));
const all = [...w.PB_SEED.map(c => c.id), ...w.PB_IDEAS.map(i => 'd-' + i.id), ...w.PB_HOLE_IDEAS.map(i => i[0]), ...w.PB_GUESTS.flatMap(g => g.nights.map((_, n) => `g-${g.id}-${n}`))];
const of = new Map(); groups.forEach((g, i) => g.ids.forEach(id => { if (of.has(id)) throw new Error(id + ' is in two groups'); if (!all.includes(id)) throw new Error('no card ' + id); of.set(id, i); }));
const lost = all.filter(id => !of.has(id)); if (lost.length) throw new Error('no group for ' + lost);
const links = [...w.PB_HOLE_LINKS, ...w.PB_SKY_LINKS, ...groups.filter(g => g.guest).flatMap(g => g.ids.slice(1).map((id, n) => [g.ids[n], id]))].map(l => l.slice(0, 2));
const dup = new Set(); links.forEach(([a, b]) => { if (!of.has(a) || !of.has(b)) throw new Error('bad link ' + a + ' ' + b); const k = [a, b].sort().join(); if (dup.has(k)) throw new Error('linked twice: ' + k); dup.add(k); });
const cross = (p, q, r, t) => { const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); return p !== r && p !== t && q !== r && q !== t && o(p, q, r) !== o(p, q, t) && o(r, t, p) !== o(r, t, q); };

// 1. a shape for each constellation: linked stars close, none on top of each other, as few crossed lines as possible
groups.forEach((g, gi) => {
  const n = g.ids.length, ix = new Map(g.ids.map((id, i) => [id, i])), es = links.filter(([a, b]) => ix.has(a) && ix.has(b)).map(([a, b]) => [ix.get(a), ix.get(b)]);
  const seen = new Set([0]); for (let k = 0; k < n; k++) es.forEach(([a, b]) => { if (seen.has(a) || seen.has(b)) seen.add(a).add(b); }); if (seen.size < n) throw new Error(g.name + ' is in pieces: ' + g.ids.filter((_, i) => !seen.has(i)));
  let best = null;
  for (let go = 0; go < 160; go++) {
    const len = es.map(() => 38 + rnd() * 26), p = g.ids.map(() => [(rnd() - .5) * 160, (rnd() - .5) * 160]);
    for (let t = 0; t < 420; t++) { const q = 1 - t / 420, f = p.map(([x, y]) => [-x * .012, -y * .012]);
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const dx = p[i][0] - p[j][0], dy = p[i][1] - p[j][1], d = Math.hypot(dx, dy) || 1, m = 900 / d / d + (d < 34 ? (34 - d) * .3 : 0); f[i][0] += dx / d * m; f[i][1] += dy / d * m; f[j][0] -= dx / d * m; f[j][1] -= dy / d * m; }
      es.forEach(([a, b], e) => { const dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], d = Math.hypot(dx, dy) || 1, m = (d - len[e]) * .09; f[a][0] += dx / d * m; f[a][1] += dy / d * m; f[b][0] -= dx / d * m; f[b][1] -= dy / d * m; });
      p.forEach((a, i) => { a[0] += Math.max(-9, Math.min(9, f[i][0])) * (.25 + q); a[1] += Math.max(-9, Math.min(9, f[i][1])) * (.25 + q); });
    }
    const cx = p.reduce((a, b) => a + b[0], 0) / n, cy = p.reduce((a, b) => a + b[1], 0) / n; p.forEach(a => { a[0] -= cx; a[1] -= cy; });
    let bad = 0; es.forEach(([a, b], i) => es.slice(0, i).forEach(([c, d]) => { if (cross(p[a], p[b], p[c], p[d])) bad += 30; }));
    es.forEach(([a, b]) => p.forEach((c, i) => { if (i === a || i === b) return; const dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], u = Math.max(0, Math.min(1, ((c[0] - p[a][0]) * dx + (c[1] - p[a][1]) * dy) / (dx * dx + dy * dy))), d = Math.hypot(c[0] - p[a][0] - u * dx, c[1] - p[a][1] - u * dy); if (d < 13) bad += 13 - d; }));
    const R = Math.max(...p.map(a => Math.hypot(...a))); if (!best || bad + R < best.bad) best = {bad: bad + R, p, R};
  }
  Object.assign(g, best);
});

// 2. a place for each constellation: ones with links between them near each other, thinkers toward the edges
const between = groups.map(() => ({})); links.forEach(([a, b]) => { const x = of.get(a), y = of.get(b); if (x !== y) { between[x][y] = (between[x][y] || 0) + 1; between[y][x] = (between[y][x] || 0) + 1; } });
let top = null;
for (let go = 0; go < 60; go++) {
  const c = groups.map(() => [rnd() * W, rnd() * H]);
  for (let t = 0; t < 900; t++) { const q = 1 - t / 900;
    groups.forEach((g, i) => { let fx = 0, fy = 0;
      groups.forEach((h, j) => { if (i === j) return; const dx = c[j][0] - c[i][0], dy = c[j][1] - c[i][1], d = Math.hypot(dx, dy) || 1, gap = d - g.R - h.R - 14; if (gap < 0) { fx += dx / d * gap * .5; fy += dy / d * gap * .5; } else if (between[i][j]) { const m = Math.min(gap, 200) * .02 * between[i][j] * q; fx += dx / d * m; fy += dy / d * m; } });
      c[i][0] = Math.max(g.R * .9 + 14, Math.min(W - g.R * .9 - 14, c[i][0] + fx + (rnd() - .5) * 30 * q * q)); c[i][1] = Math.max(g.R * .9 + 30, Math.min(H - g.R * .9 - 10, c[i][1] + fy + (rnd() - .5) * 30 * q * q)); });
  }
  let bad = 0; groups.forEach((g, i) => groups.slice(0, i).forEach((h, j) => { const d = Math.hypot(c[i][0] - c[j][0], c[i][1] - c[j][1]); bad += Math.max(0, g.R + h.R + 6 - d) * 14 + (between[i][j] || 0) * d * .12; }));
  if (!top || bad < top.bad) top = {bad, c};
}
const at = {};
const put = () => groups.forEach((g, i) => g.ids.forEach((id, k) => { const [x, y] = g.p[k], a = g.a || 0; at[id] = [top.c[i][0] + x * Math.cos(a) - y * Math.sin(a), top.c[i][1] + x * Math.sin(a) + y * Math.cos(a)]; }));
put();
// 3. turn each one so its links to the others are short
for (let k = 0; k < 4; k++) groups.forEach((g, i) => { let b = null; for (let a = 0; a < 6.28; a += .13) { g.a = a; let sum = 0; g.ids.forEach((id, n) => { const [x, y] = g.p[n], px = top.c[i][0] + x * Math.cos(a) - y * Math.sin(a), py = top.c[i][1] + x * Math.sin(a) + y * Math.cos(a); links.forEach(([l, m]) => { const o = l === id ? m : m === id ? l : null; if (o && of.get(o) !== i) sum += Math.hypot(px - at[o][0], py - at[o][1]); }); if (px < 12 || px > W - 12 || py < 24) sum += 500; }); if (!b || sum < b.sum) b = {sum, a}; } g.a = b.a; put(); });
// 4. nudge apart anything still too close
for (let t = 0; t < 200; t++) for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) { const a = at[all[i]], b = at[all[j]], dx = a[0] - b[0], dy = a[1] - b[1], d = Math.hypot(dx, dy) || 1; if (d < 27) { const m = (27 - d) / 2 / d; a[0] += dx * m; a[1] += dy * m; b[0] -= dx * m; b[1] -= dy * m; } }
all.forEach(id => { at[id][0] = Math.max(16, Math.min(W - 16, at[id][0])); at[id][1] = Math.max(26, Math.min(H, at[id][1])); });
fs.writeFileSync(path.join(root, 'sky-map.js'), '// Where each star sits, made by tools/build-sky.js. Don\'t edit by hand.\nwindow.PB_SKY_AT = ' + JSON.stringify(Object.fromEntries(all.map(id => [id, at[id].map(Math.round)]))) + ';\n');
console.log(all.length + ' stars, ' + groups.length + ' constellations, ' + links.length + ' links. Crowding ' + Math.round(top.bad));
